-- Apply to an existing database to sync the demo promotion prices.
UPDATE `products` SET `sale_price` = 12.00 WHERE `name` = 'Classic Cheese Burger' AND `price` = 15.00;
UPDATE `products` SET `sale_price` = 11.90 WHERE `name` = 'Margherita Cheese Pizza' AND `price` = 14.00;
