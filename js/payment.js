/**
 * MAY SKINCARE HUB - M-Pesa Payment
 * The customer sends money to the number in config.js, then pastes their M-Pesa message
 * (or types the name they paid with). That confirmation goes to the shop on WhatsApp with the order.
 *
 * This cannot check that money arrived. Always confirm the payment in your own M-Pesa
 * messages before releasing an order.
 */

// If the phone reloads the page while the customer is in M-Pesa or WhatsApp, pick up where they left off
const PAYMENT_RESUME_LIMIT_MS = 3 * 60 * 60 * 1000;

const savePaymentProgress = (progress) => {
    try {
        localStorage.setItem(STORE_CONFIG.storageKeys.paymentInProgress, JSON.stringify(progress));
    } catch (e) {
        console.error("Error saving payment progress", e);
    }
};

const loadPaymentProgress = () => {
    try {
        const progress = JSON.parse(localStorage.getItem(STORE_CONFIG.storageKeys.paymentInProgress));
        return progress && Date.now() - progress.startedAt < PAYMENT_RESUME_LIMIT_MS ? progress : null;
    } catch (e) {
        return null;
    }
};

const clearPaymentProgress = () => {
    try {
        localStorage.removeItem(STORE_CONFIG.storageKeys.paymentInProgress);
    } catch (e) {
        console.error("Error clearing payment progress", e);
    }
};

// Read what the customer typed: a full M-Pesa message, just the code, or their name
const readPaymentConfirmation = (input) => {
    const text = input.trim();

    // M-Pesa codes are 10 letters and numbers starting with a letter, e.g. SGL31HA2UV
    const codeMatch = text.match(/\b(?=[A-Z]*\d)[A-Z][A-Z0-9]{9}\b/i);
    const amountMatch = text.match(/Ksh\s*([\d,]+(?:\.\d{1,2})?)\s+(?:sent|paid)/i);
    const numberMatch = text.match(/\b(?:254|0)([17]\d{8})\b/);

    return {
        code: codeMatch ? codeMatch[0].toUpperCase() : null,
        amount: amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : null,
        sentToOtherNumber: !!numberMatch && !STORE_CONFIG.mpesa.number.endsWith(numberMatch[1]),
        // Leave out the customer's M-Pesa balance and limits: the shop doesn't need them
        text: text.split(/\s*(?:New\s+M-?PESA\s+balance|Transaction\s+cost)/i)[0].trim()
    };
};

const buildPaymentMessage = (confirmation) => {
    const { code, text } = confirmation;
    const lines = [];
    if (code) lines.push(`Code: ${code}`);
    if (text.toUpperCase() !== code) {
        lines.push(/ksh|confirmed/i.test(text) ? `Message: ${text}` : `Paid by: ${text}`);
    }

    return `Hi ${STORE_CONFIG.companyName}, I have paid for this order by M-Pesa:\n\n` +
        getOrderSummary().text +
        `\n\nM-Pesa confirmation\n${lines.join('\n')}` +
        `\n\nPlease confirm you have received it. Thank you!`;
};

// Show the code we found, and point out anything that doesn't match the order
const updatePaymentStatus = () => {
    const input = document.getElementById('payment-confirmation');
    const status = document.getElementById('payment-status');
    if (!input || !status) return;

    const { code, amount, sentToOtherNumber } = readPaymentConfirmation(input.value);
    const { total } = getOrderSummary();
    const money = (value) => `${STORE_CONFIG.currencySymbol}${formatMoney(value)}`;

    let message = '';
    let isWarning = true;
    if (sentToOtherNumber) {
        message = `This message shows a payment to a different number, not ${STORE_CONFIG.mpesa.displayNumber}. Please check it's the right one.`;
    } else if (amount !== null && amount !== total) {
        message = `This message shows ${money(amount)}, but your order is ${money(total)}. You can still send it and we'll sort it out with you.`;
    } else if (code) {
        message = `M-Pesa code found: ${code}`;
        isWarning = false;
    }

    status.textContent = message;
    status.classList.toggle('warning', isWarning);
};

const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // Fall through to the older method below
        }
    }
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    const copied = document.execCommand('copy');
    helper.remove();
    return copied;
};

const showPaymentView = (view) => {
    const payView = document.getElementById('payment-pay-view');
    const sentView = document.getElementById('payment-sent-view');
    if (payView) payView.style.display = view === 'pay' ? 'block' : 'none';
    if (sentView) sentView.style.display = view === 'sent' ? 'block' : 'none';
};

const openPaymentModal = () => {
    const modalOverlay = document.getElementById('payment-modal-overlay');
    const { total, hasCustomItems } = getOrderSummary();
    if (!modalOverlay || total <= 0) return;

    document.getElementById('payment-amount').textContent = `${STORE_CONFIG.currencySymbol}${formatMoney(total)}`;
    document.getElementById('payment-custom-note').style.display = hasCustomItems ? 'block' : 'none';

    const progress = loadPaymentProgress();
    if (!progress) savePaymentProgress({ startedAt: Date.now() });
    showPaymentView(progress && progress.sentMessage ? 'sent' : 'pay');
    updatePaymentStatus();
    modalOverlay.classList.add('show');
};

const closePaymentModal = () => {
    const modalOverlay = document.getElementById('payment-modal-overlay');
    if (!modalOverlay || !modalOverlay.classList.contains('show')) return;
    modalOverlay.classList.remove('show');
    clearPaymentProgress();
};

const initPayment = () => {
    const modalOverlay = document.getElementById('payment-modal-overlay');
    const payNowBtn = document.getElementById('pay-now-btn');
    const closeBtn = document.getElementById('close-payment-modal');
    const form = document.getElementById('payment-form');
    const input = document.getElementById('payment-confirmation');
    const resendBtn = document.getElementById('payment-resend-btn');
    const doneBtn = document.getElementById('payment-done-btn');
    if (!modalOverlay || !form || !input) return;

    // Payment details come from config.js, so they only need changing in one place
    modalOverlay.querySelectorAll('.mpesa-number').forEach(el => { el.textContent = STORE_CONFIG.mpesa.displayNumber; });
    modalOverlay.querySelectorAll('.mpesa-name').forEach(el => { el.textContent = STORE_CONFIG.mpesa.name; });

    if (payNowBtn) payNowBtn.addEventListener('click', openPaymentModal);
    if (closeBtn) closeBtn.addEventListener('click', closePaymentModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closePaymentModal();
    });

    modalOverlay.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const value = btn.getAttribute('data-copy') === 'number'
                ? STORE_CONFIG.mpesa.number
                : String(getOrderSummary().total);
            const copied = await copyText(value);
            btn.innerHTML = copied ? '<i class="fas fa-check"></i> Copied' : 'Copy failed';
            setTimeout(() => { btn.innerHTML = '<i class="far fa-copy"></i> Copy'; }, 2000);
        });
    });

    input.addEventListener('input', () => {
        input.setCustomValidity('');
        updatePaymentStatus();
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (input.value.trim().length < 3) {
            input.setCustomValidity('Paste your M-Pesa message, or type the name you paid with.');
            input.reportValidity();
            return;
        }

        const sentMessage = buildPaymentMessage(readPaymentConfirmation(input.value));
        savePaymentProgress({ startedAt: Date.now(), sentMessage });
        openWhatsApp(sentMessage);
        showPaymentView('sent');
    });

    if (resendBtn) {
        resendBtn.addEventListener('click', () => {
            const progress = loadPaymentProgress();
            if (progress && progress.sentMessage) openWhatsApp(progress.sentMessage);
        });
    }

    if (doneBtn) {
        doneBtn.addEventListener('click', () => {
            closePaymentModal();
            input.value = '';
            clearCart();
            document.getElementById('cart-sidebar').classList.remove('open');
            document.getElementById('cart-overlay').classList.remove('show');
        });
    }

    // Coming back from M-Pesa or WhatsApp to a reloaded page
    if (loadPaymentProgress()) openPaymentModal();
};
