/**
 * MAY SKINCARE HUB - Store Configuration
 * Centralized settings for company branding, contact details, currency, and WhatsApp checkout.
 */

const STORE_CONFIG = {
    companyName: "MAY SKINCARE HUB",
    whatsappNumber: "254716314057",
    email: "mayskincarehub@gmail.com",
    // Where customers send money when they choose "Pay with M-Pesa"
    mpesa: {
        number: "0716314057",
        displayNumber: "0716 314 057",
        name: "Mary Wachira"
    },
    currency: "KSH",
    currencySymbol: "KSH ",
    storageKeys: {
        cart: "msh_cart",
        wishlist: "msh_wishlist",
        recentlyViewed: "msh_recently_viewed",
        skinProfile: "msh_skin_profile",
        quizResults: "msh_quiz_results",
        paymentInProgress: "msh_payment_in_progress"
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = STORE_CONFIG;
}
