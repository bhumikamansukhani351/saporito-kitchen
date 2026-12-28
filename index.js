try {
  require('node:process').loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const { randomUUID } = require('crypto');

if (!process.env.SESSION_SECRET) {
  throw new Error('Set SESSION_SECRET in your environment before starting the app.');
}

const app = express();
const port = Number(process.env.PORT || 8080);
const paypalCurrency = process.env.PAYPAL_CURRENCY || 'USD';
const paypalEnvironment = process.env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox';
const paypalApiBase = paypalEnvironment === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

const db = mysql.createPool({
  connectionLimit: 10,
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'node_project',
  charset: 'utf8mb4'
});

function query(sql, values = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, values, (error, result) => error ? reject(error) : resolve(result));
  });
}

function effectivePrice(product) {
  const salePrice = Number(product.sale_price);
  return Number.isFinite(salePrice) && salePrice > 0 ? salePrice : Number(product.price);
}

function calculateTotal(cart) {
  return cart.reduce((sum, item) => sum + effectivePrice(item) * Number(item.quantity), 0);
}

function money(value) {
  return Number(value).toFixed(2);
}

function hasConfiguredValue(value) {
  return typeof value === 'string' && value.trim().length > 0 && !/^(your-|replace-with|change-me)/i.test(value.trim());
}

function requireCart(req, res, next) {
  if (!Array.isArray(req.session.cart) || req.session.cart.length === 0) {
    // PayPal's buttons call the API with fetch, which needs JSON, not a redirect to a page.
    if (req.path.startsWith('/api/')) {
      return res.status(409).json({ error: 'Your cart is empty.', redirect: '/cart' });
    }
    return res.redirect('/cart');
  }
  next();
}

async function paypalRequest(path, method = 'GET', payload) {
  const clientId = (process.env.PAYPAL_CLIENT_ID || '').trim();
  const clientSecret = (process.env.PAYPAL_CLIENT_SECRET || '').trim();
  if (!hasConfiguredValue(clientId) || !hasConfiguredValue(clientSecret)) {
    const environmentName = paypalEnvironment === 'sandbox' ? 'Sandbox' : 'Live';
    const error = new Error(`PayPal ${environmentName} credentials are not configured.`);
    error.status = 503;
    throw error;
  }

  const tokenResponse = await fetch(`${paypalApiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  const tokenBody = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenBody.access_token) {
    throw new Error('Could not authenticate with PayPal. Check the configured credentials and environment.');
  }

  const response = await fetch(`${paypalApiBase}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${tokenBody.access_token}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': randomUUID()
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) })
  });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.message || 'PayPal could not complete the request.');
    error.status = response.status;
    throw error;
  }
  return body;
}

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: '20kb' }));
app.use(session({
  name: 'restaurant.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000
  }
}));
app.use((req, res, next) => {
  const cart = Array.isArray(req.session.cart) ? req.session.cart : [];
  res.locals.cartCount = cart.reduce((count, item) => count + Number(item.quantity || 0), 0);
  res.locals.cartQuantities = Object.fromEntries(
    cart.map(item => [String(item.id), Number(item.quantity || 0)])
  );
  next();
});

app.get('/', async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM products');
    res.render('pages/index', { result });
  } catch (error) {
    next(error);
  }
});

app.post('/add_to_cart', async (req, res, next) => {
  const id = Number.parseInt(req.body.id, 10);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).send('Invalid product.');

  try {
    const products = await query('SELECT id, name, price, sale_price, image FROM products WHERE id = ?', [id]);
    if (products.length === 0) return res.status(404).send('Product not found.');

    const product = products[0];
    const cart = req.session.cart || [];
    const existing = cart.find(item => Number(item.id) === id);
    if (existing) existing.quantity = Number(existing.quantity) + 1;
    else cart.push({ ...product, quantity: 1 });

    req.session.cart = cart;
    req.session.total = calculateTotal(cart);
    if (req.get('X-Requested-With') === 'XMLHttpRequest') {
      const cartCount = cart.reduce((count, item) => count + Number(item.quantity || 0), 0);
      return res.json({ ok: true, cartCount, productId: id, itemQuantity: Number((cart.find(item => Number(item.id) === id) || {}).quantity || 0), productName: product.name });
    }
    res.redirect('/cart');
  } catch (error) {
    next(error);
  }
});

app.get('/cart', (req, res) => {
  const cart = req.session.cart || [];
  const total = calculateTotal(cart);
  req.session.total = total;
  res.render('pages/cart', { cart, total });
});

app.post('/remove_product', (req, res) => {
  const id = Number.parseInt(req.body.id, 10);
  const cart = req.session.cart || [];
  req.session.cart = cart.filter(item => Number(item.id) !== id);
  req.session.total = calculateTotal(req.session.cart);
  res.redirect('/cart');
});

app.post('/edit_product_quantity', (req, res) => {
  const id = Number.parseInt(req.body.id, 10);
  const cart = req.session.cart || [];
  const item = cart.find(product => Number(product.id) === id);
  let itemQuantity = item ? Number(item.quantity) : 0;

  if (item && req.body.increase_product_quantity_btn) {
    item.quantity = Number(item.quantity) + 1;
    itemQuantity = item.quantity;
  } else if (item && req.body.decrease_product_quantity_btn) {
    if (req.body.remove_when_zero === '1' && Number(item.quantity) <= 1) {
      req.session.cart = cart.filter(product => Number(product.id) !== id);
      itemQuantity = 0;
    } else {
      item.quantity = Math.max(1, Number(item.quantity) - 1);
      itemQuantity = item.quantity;
    }
  }

  const updatedCart = req.session.cart || cart;
  req.session.cart = updatedCart;
  req.session.total = calculateTotal(updatedCart);
  if (req.get('X-Requested-With') === 'XMLHttpRequest') {
    const cartCount = updatedCart.reduce((count, product) => count + Number(product.quantity || 0), 0);
    return res.json({ ok: true, cartCount, productId: id, itemQuantity });
  }
  res.redirect('/cart');
});

app.get('/checkout', requireCart, (req, res) => {
  const total = calculateTotal(req.session.cart);
  req.session.total = total;
  res.render('pages/checkout', { total, cart: req.session.cart });
});

app.post('/place_order', requireCart, async (req, res, next) => {
  const { name, email, phone, city, address } = req.body;
  if (![name, email, phone, city, address].every(value => typeof value === 'string' && value.trim())) {
    return res.status(400).send('Please provide your name, email, phone, city, and delivery address.');
  }

  const cart = req.session.cart;
  const total = calculateTotal(cart);
  const productIds = cart.map(item => item.id).join(',');
  let connection;

  try {
    connection = await new Promise((resolve, reject) => db.getConnection((error, conn) => error ? reject(error) : resolve(conn)));
    await new Promise((resolve, reject) => connection.beginTransaction(error => error ? reject(error) : resolve()));
    const orderResult = await new Promise((resolve, reject) => {
      connection.query(
        'INSERT INTO orders (cost, name, email, status, city, address, phone, date, products_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [money(total), name.trim(), email.trim(), 'not paid', city.trim(), address.trim(), phone.trim(), new Date(), productIds],
        (error, result) => error ? reject(error) : resolve(result)
      );
    });
    const orderId = orderResult.insertId;
    const itemRows = cart.map(item => [
      orderId,
      item.id,
      item.name,
      money(effectivePrice(item)),
      item.image,
      Number(item.quantity),
      new Date()
    ]);
    await new Promise((resolve, reject) => {
      connection.query(
        'INSERT INTO order_items (order_id, product_id, product_name, product_price, product_image, product_quantity, order_date) VALUES ?',
        [itemRows],
        error => error ? reject(error) : resolve()
      );
    });
    await new Promise((resolve, reject) => connection.commit(error => error ? reject(error) : resolve()));
    req.session.order_id = orderId;
    req.session.total = total;
    req.session.paypalOrderId = null;
    req.session.paymentCompleted = false;
    req.session.cashOnDeliveryConfirmed = false;
    res.redirect('/payment');
  } catch (error) {
    if (connection) await new Promise(resolve => connection.rollback(() => resolve()));
    next(error);
  } finally {
    if (connection) connection.release();
  }
});

app.get('/payment', requireCart, (req, res) => {
  if (!req.session.order_id) return res.redirect('/checkout');
  const total = calculateTotal(req.session.cart);
  req.session.total = total;
  const paypalClientId = (process.env.PAYPAL_CLIENT_ID || '').trim();
  const paypalClientSecret = (process.env.PAYPAL_CLIENT_SECRET || '').trim();
  const paypalReady = hasConfiguredValue(paypalClientId) && hasConfiguredValue(paypalClientSecret);
  // Keeps the Back button from showing PayPal buttons for an order that is already placed.
  res.set('Cache-Control', 'no-store');
  res.render('pages/payment', {
    total,
    cart: req.session.cart,
    codError: req.query.codError === '1',
    paypalClientId: paypalReady ? paypalClientId : '',
    paypalReady,
    paypalEnvironment,
    paypalCurrency
  });
});

app.post('/cash-on-delivery', async (req, res) => {
  if (!req.session.order_id) return res.redirect('/checkout');
  if (req.session.cashOnDeliveryConfirmed) return res.redirect('/thank_you');
  if (req.session.paymentCompleted) return res.redirect('/thank_you');

  try {
    await query('UPDATE orders SET status = ? WHERE id = ?', ['cash on delivery', req.session.order_id]);
    req.session.cashOnDeliveryConfirmed = true;
    req.session.cart = [];
    return res.redirect('/thank_you');
  } catch (error) {
    console.error('Cash on delivery confirmation failed:', error.message);
    return res.redirect('/payment?codError=1');
  }
});
app.post('/api/paypal/orders', requireCart, async (req, res) => {
  if (!req.session.order_id) return res.status(400).json({ error: 'Place an order before paying.' });

  try {
    const total = money(calculateTotal(req.session.cart));
    const order = await paypalRequest('/v2/checkout/orders', 'POST', {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: String(req.session.order_id),
        custom_id: String(req.session.order_id),
        amount: { currency_code: paypalCurrency, value: total }
      }]
    });
    req.session.paypalOrderId = order.id;
    req.session.total = Number(total);
    res.json({ id: order.id });
  } catch (error) {
    console.error('PayPal create order failed:', error.message);
    res.status(error.status || 502).json({ error: error.message });
  }
});

app.post('/api/paypal/orders/:paypalOrderId/capture', requireCart, async (req, res) => {
  const { paypalOrderId } = req.params;
  if (!req.session.order_id || !req.session.paypalOrderId || paypalOrderId !== req.session.paypalOrderId) {
    return res.status(400).json({ error: 'This PayPal order does not match your checkout session.' });
  }
  if (req.session.paymentCompleted) return res.json({ ok: true });

  try {
    const capturedOrder = await paypalRequest(
      `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      'POST',
      {}
    );
    const unit = (capturedOrder.purchase_units || []).find(
      item => String(item.reference_id || item.custom_id) === String(req.session.order_id)
    );
    const capture = unit && unit.payments && unit.payments.captures && unit.payments.captures[0];
    const expectedAmount = money(calculateTotal(req.session.cart));
    const capturedAmount = capture && capture.amount;

    if (
      capturedOrder.status !== 'COMPLETED' ||
      !capture || capture.status !== 'COMPLETED' ||
      !capturedAmount || capturedAmount.currency_code !== paypalCurrency ||
      capturedAmount.value !== expectedAmount
    ) {
      return res.status(400).json({ error: 'PayPal did not confirm the expected completed payment.' });
    }

    let connection;
    try {
      connection = await new Promise((resolve, reject) => db.getConnection((error, conn) => error ? reject(error) : resolve(conn)));
      await new Promise((resolve, reject) => connection.beginTransaction(error => error ? reject(error) : resolve()));
      await new Promise((resolve, reject) => connection.query(
        'INSERT INTO payments (order_id, transaction_id, date) VALUES (?, ?, ?)',
        [req.session.order_id, capture.id, new Date()],
        error => error ? reject(error) : resolve()
      ));
      await new Promise((resolve, reject) => connection.query(
        'UPDATE orders SET status = ? WHERE id = ?',
        ['paid', req.session.order_id],
        error => error ? reject(error) : resolve()
      ));
      await new Promise((resolve, reject) => connection.commit(error => error ? reject(error) : resolve()));
      req.session.paymentCompleted = true;
      res.json({ ok: true });
    } catch (error) {
      if (connection) await new Promise(resolve => connection.rollback(() => resolve()));
      throw error;
    } finally {
      if (connection) connection.release();
    }
  } catch (error) {
    console.error('PayPal capture failed:', error.message);
    res.status(error.status || 502).json({ error: error.message });
  }
});

app.get('/verify_payment', async (req, res) => {
  const transactionId = req.query.transaction_id;
  if (!req.session.order_id || typeof transactionId !== 'string' || !/^[A-Z0-9]{1,20}$/.test(transactionId)) {
    return res.status(400).type('html').send('<h1>Order confirmation unavailable</h1><p>Please return to your order.</p><a href="/cart">Back to cart</a>');
  }
  if (req.session.paymentCompleted) return res.redirect('/thank_you');

  let connection;
  try {
    const capture = await paypalRequest('/v2/payments/captures/' + encodeURIComponent(transactionId));
    const orders = await query('SELECT cost FROM orders WHERE id = ?', [req.session.order_id]);
    const amount = capture.amount;
    if (!orders.length || capture.status !== 'COMPLETED' || !amount ||
        amount.currency_code !== paypalCurrency || money(amount.value) !== money(orders[0].cost)) {
      throw new Error('The payment has not been confirmed for this order.');
    }

    connection = await new Promise((resolve, reject) => db.getConnection((error, conn) => error ? reject(error) : resolve(conn)));
    await new Promise((resolve, reject) => connection.beginTransaction(error => error ? reject(error) : resolve()));
    await new Promise((resolve, reject) => connection.query(
      'SELECT id FROM orders WHERE id = ? FOR UPDATE', [req.session.order_id],
      error => error ? reject(error) : resolve()
    ));
    const existing = await new Promise((resolve, reject) => connection.query(
      'SELECT order_id FROM payments WHERE transaction_id = ?', [transactionId],
      (error, rows) => error ? reject(error) : resolve(rows)
    ));
    if (existing.length && String(existing[0].order_id) !== String(req.session.order_id)) {
      throw new Error('This payment is already recorded for another order.');
    }
    if (!existing.length) {
      await new Promise((resolve, reject) => connection.query(
        'INSERT INTO payments (order_id, transaction_id, date) VALUES (?, ?, ?)',
        [req.session.order_id, transactionId, new Date()],
        error => error ? reject(error) : resolve()
      ));
    }
    await new Promise((resolve, reject) => connection.query(
      'UPDATE orders SET status = ? WHERE id = ?', ['paid', req.session.order_id],
      error => error ? reject(error) : resolve()
    ));
    await new Promise((resolve, reject) => connection.commit(error => error ? reject(error) : resolve()));
    req.session.paymentCompleted = true;
    return res.redirect('/thank_you');
  } catch (error) {
    if (connection) await new Promise(resolve => connection.rollback(() => resolve()));
    console.error('Payment confirmation failed:', error.message);
    return res.redirect('/thank_you');
  } finally {
    if (connection) connection.release();
  }
});
app.get('/thank_you', (req, res) => {
  if (!req.session.order_id) return res.redirect('/');
  res.render('pages/thank_you', { order_id: req.session.order_id, cashOnDelivery: !!req.session.cashOnDeliveryConfirmed, confirmationPending: !req.session.paymentCompleted && !req.session.cashOnDeliveryConfirmed });
});

app.get('/single_product', async (req, res, next) => {
  const id = Number.parseInt(req.query.id, 10);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).send('Invalid product.');

  try {
    const result = await query('SELECT * FROM products WHERE id = ?', [id]);
    if (result.length === 0) return res.status(404).send('Product not found.');
    res.render('pages/single_product', { result });
  } catch (error) {
    next(error);
  }
});

app.get('/products', async (req, res, next) => {
  const searchQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const requestedDiscount = Number(req.query.discount);
  const discountPercent = [15, 20].includes(requestedDiscount) ? requestedDiscount : null;
  const conditions = [];
  const values = [];

  if (searchQuery) {
    conditions.push('(name LIKE ? OR description LIKE ? OR category LIKE ?)');
    values.push(`%${searchQuery}%`, `%${searchQuery}%`, `%${searchQuery}%`);
  }
  if (discountPercent) {
    conditions.push('sale_price IS NOT NULL AND ABS(sale_price - ROUND(price * (1 - ? / 100), 2)) < 0.01');
    values.push(discountPercent);
  }

  try {
    const sql = `SELECT * FROM products${conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''}`;
    const result = await query(sql, values);
    res.render('pages/products', { result, searchQuery, discountPercent });
  } catch (error) {
    next(error);
  }
});

app.get('/about', (req, res) => res.render('pages/about'));

app.use((error, req, res, next) => {
  console.error('Request failed:', error.message);
  if (res.headersSent) return next(error);
  res.status(500).send('Something went wrong. Please try again.');
});

app.listen(port, () => console.log(`Restaurant app listening on port ${port}`));