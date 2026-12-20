// to get current year
function getYear() {
    var currentDate = new Date();
    var currentYear = currentDate.getFullYear();
    document.querySelector("#displayYear").innerHTML = currentYear;
}

getYear();


// isotope js
$(window).on('load', function () {
    $('.filters_menu li').click(function () {
        $('.filters_menu li').removeClass('active');
        $(this).addClass('active');

        var data = $(this).attr('data-filter');
        $grid.isotope({
            filter: data
        })
    });

    var $grid = $(".grid").isotope({
        itemSelector: ".all",
        percentPosition: false,
        masonry: {
            columnWidth: ".all"
        }
    })
});

// nice select
$(document).ready(function() {
    $('select').niceSelect();
  });

// client section owl carousel
$(".client_owl-carousel").owlCarousel({
    loop: true,
    margin: 0,
    dots: false,
    nav: true,
    navText: [],
    autoplay: true,
    autoplayHoverPause: true,
    navText: [
        '<i class="fa fa-angle-left" aria-hidden="true"></i>',
        '<i class="fa fa-angle-right" aria-hidden="true"></i>'
    ],
    responsive: {
        0: {
            items: 1
        },
        768: {
            items: 2
        },
        1000: {
            items: 2
        }
    }
});

// Reveal the compact search field on demand; don't send an empty search.
document.querySelectorAll('.header-search').forEach(function (form) {
    var input = form.querySelector('.header-search-input');
    form.addEventListener('submit', function (event) {
        if (!form.classList.contains('is-open')) {
            event.preventDefault();
            form.classList.add('is-open');
            input.focus();
            return;
        }
        if (!input.value.trim()) {
            event.preventDefault();
            input.focus();
        }
    });
});


// Add items without leaving the current menu or product page.
var cartNoticeTimer;
function showCartNotice(message) {
    var notice = document.getElementById('cart-feedback');
    if (!notice) {
        notice = document.createElement('div');
        notice.id = 'cart-feedback';
        notice.className = 'cart-feedback';
        notice.setAttribute('role', 'status');
        notice.setAttribute('aria-live', 'polite');
        document.body.appendChild(notice);
    }
    notice.textContent = message;
    notice.classList.add('is-visible');
    clearTimeout(cartNoticeTimer);
    cartNoticeTimer = setTimeout(function () { notice.classList.remove('is-visible'); }, 2600);
}

function updateCartBadge(count) {
    document.querySelectorAll('.cart_link').forEach(function (link) {
        var badge = link.querySelector('.cart-count');
        if (count <= 0) {
            if (badge) badge.remove();
            return;
        }
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'cart-count';
            link.appendChild(badge);
        }
        badge.textContent = count;
        badge.setAttribute('aria-label', count + ' items in cart');
    });
}

function updateMenuProduct(productId, quantity) {
    document.querySelectorAll('.menu-cart-controls').forEach(function (controls) {
        if (controls.dataset.productId !== String(productId)) return;
        var action = controls.closest('.menu-cart-action');
        var addForm = action && action.querySelector('.add-to-cart-form');
        var quantityValue = controls.querySelector('.menu-cart-quantity-value');
        controls.hidden = quantity <= 0;
        if (addForm) addForm.hidden = quantity > 0;
        if (quantityValue) quantityValue.textContent = quantity;
    });
}

async function sendCartUpdate(form, submitter) {
    var body = new URLSearchParams(new FormData(form));
    if (submitter && submitter.name) body.append(submitter.name, submitter.value || '1');
    var response = await fetch(form.action, {
        method: 'POST',
        body: body,
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' }
    });
    var result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Could not update your cart.');
    updateCartBadge(result.cartCount);
    updateMenuProduct(result.productId, result.itemQuantity);
    return result;
}

document.querySelectorAll('form.add-to-cart-form').forEach(function (form) {
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var button = event.submitter || form.querySelector('[type="submit"]');
        if (button) button.disabled = true;
        try {
            var result = await sendCartUpdate(form, button);
            showCartNotice(result.productName + ' added to your cart.');
        } catch (error) {
            showCartNotice(error.message || 'Could not add this item. Please try again.');
        } finally {
            if (button) button.disabled = false;
        }
    });
});

document.querySelectorAll('form.menu-qty-form').forEach(function (form) {
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var button = event.submitter;
        if (button) button.disabled = true;
        try {
            await sendCartUpdate(form, button);
        } catch (error) {
            showCartNotice(error.message || 'Could not update your cart. Please try again.');
        } finally {
            if (button) button.disabled = false;
        }
    });
});
