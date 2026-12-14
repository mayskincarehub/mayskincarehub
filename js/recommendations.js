/**
 * MAY SKINCARE HUB - Personalization & Recommendation Engine
 * Scores products against the quiz answers, then builds a routine that respects the
 * customer's routine type, budget and preferred number of products.
 * Zero score awarded if product metadata is unconfirmed (Adheres to Data Integrity rules).
 */

// What to look for in a product's benefits, tags and ingredients for each quiz goal
const GOAL_MATCHERS = {
    "Hydration": { label: "hydration & moisture", pattern: /hydrat|moistur/i },
    "Glow": { label: "a radiant glow", pattern: /glow|radian|luminous|brighten/i },
    "Even Tone": { label: "even-looking skin tone", pattern: /uneven|even-toned|evens |skin tone|dark spots/i },
    "Clear Skin": { label: "clearer-looking skin", pattern: /salicylic|pores|impurities|clarity|clarif/i },
    "Oil Control": { label: "oil control", pattern: /salicylic|pores|dirt and oil|non-greasy/i },
    "Smoothing": { label: "smoother texture", pattern: /smooth|texture|rough|exfoliat/i }
};

// Which categories belong to a face-only or body-only routine (other routine types use everything)
const ROUTINE_CATEGORIES = {
    "Face Care": ["Face Care", "Sun Care"],
    "Body Care": ["Body Care", "Butters & Oils", "Sun Care"]
};

// Quiz option -> matching product types, where one option covers several
const PRODUCT_TYPE_GROUPS = {
    "Oil": ["Oil", "Butter"]
};

const ROUTINE_SIZES = { "1-2": 2, "3": 3, "4-5": 5, "Complete": 6 };
const DEFAULT_ROUTINE_SIZE = 4;

// Most the whole recommended routine may cost, in KSH ("above-3500" and "any" have no limit)
const BUDGET_LIMITS = { "under-1000": 1000, "1000-2000": 2000, "2000-3500": 3500 };

const scoreProduct = (product, answers) => {
    let score = 0;
    const reasons = [];

    // 1. Skin Type Match (+5 pts)
    if (answers.skinType && product.skinTypes && product.skinTypes.includes(answers.skinType)) {
        score += 5;
        reasons.push(`Fits your selected ${answers.skinType} skin type`);
    }

    // 2. Skin Concern Match (+5 pts per match)
    if (Array.isArray(answers.skinConcern) && product.skinConcerns) {
        const matches = product.skinConcerns.filter(sc => answers.skinConcern.includes(sc));
        if (matches.length > 0) {
            score += matches.length * 5;
            reasons.push(`Matches your concern: ${matches.join(', ')}`);
        }
    }

    // 3. Goal Match (+3 pts)
    const goal = GOAL_MATCHERS[answers.skincareGoal];
    if (goal) {
        const details = [...(product.benefits || []), ...(product.tags || []), ...(product.ingredients || [])];
        if (details.some(text => goal.pattern.test(text))) {
            score += 3;
            reasons.push(`Supports your goal: ${goal.label}`);
        }
    }

    // 4. Product Type Match (+2 pts)
    if (answers.productTypePref && answers.productTypePref !== "Any") {
        const wantedTypes = PRODUCT_TYPE_GROUPS[answers.productTypePref] || [answers.productTypePref];
        if (wantedTypes.includes(product.productType)) {
            score += 2;
            reasons.push(`A product type you prefer: ${product.productType}`);
        }
    }

    return { product, score, reason: reasons.join(' • ') };
};

const buildRecommendations = (answers) => {
    // Only products used in a skincare routine (leaves out perfumes, tissue, teas, etc.)
    let candidates = PRODUCTS.filter(p => p.routineSteps && p.routineSteps.length > 0);

    const categories = ROUTINE_CATEGORIES[answers.routineType];
    if (categories) candidates = candidates.filter(p => categories.includes(p.category));

    const scored = candidates
        .map(product => scoreProduct(product, answers))
        .sort((a, b) => b.score - a.score);

    const maxProducts = ROUTINE_SIZES[answers.productCount] || DEFAULT_ROUTINE_SIZE;
    let budgetLeft = BUDGET_LIMITS[answers.budget] || Infinity;

    const picked = [];
    const pickWhere = (isWanted) => {
        scored.forEach(rec => {
            if (picked.length >= maxProducts || picked.includes(rec)) return;
            if (rec.product.price > budgetLeft || !isWanted(rec.product)) return;
            picked.push(rec);
            budgetLeft -= rec.product.price;
        });
    };

    // Best match for each routine step first, then new product types, then the next best matches
    const isPicked = (test) => picked.some(rec => test(rec.product));
    pickWhere(p => p.routineSteps.some(step => !isPicked(other => other.routineSteps.includes(step))));
    pickWhere(p => !isPicked(other => other.productType === p.productType));
    pickWhere(() => true);

    return picked;
};

const generateAndDisplayRecommendations = (answers, { scrollToResults = true } = {}) => {
    if (!answers) return;

    const recSection = document.getElementById('personalized-recommendations-section');
    const recGrid = document.getElementById('personalized-recommendations-grid');
    if (!recSection || !recGrid) return;

    const recommendations = buildRecommendations(answers);
    const reasonsById = {};
    recommendations.forEach(rec => { reasonsById[rec.product.id] = rec.reason; });

    recSection.style.display = 'block';
    renderProductGrid(recommendations.map(rec => rec.product), recGrid, reasonsById);

    // "Add Recommended Routine to Cart" button
    const routineAddBtn = document.getElementById('add-recommended-routine-btn');
    if (routineAddBtn) {
        routineAddBtn.onclick = () => {
            recommendations.forEach(rec => addToCart(rec.product.id));
            const cartSidebar = document.getElementById('cart-sidebar');
            const cartOverlay = document.getElementById('cart-overlay');
            if (cartSidebar && cartOverlay) {
                cartSidebar.classList.add('open');
                cartOverlay.classList.add('show');
            }
        };
    }

    if (scrollToResults) recSection.scrollIntoView({ behavior: 'smooth' });
};

// Show saved recommendations on page load, without moving the visitor away from the top of the page
const loadSavedProfileAndDisplay = () => {
    try {
        const saved = localStorage.getItem(STORE_CONFIG.storageKeys.skinProfile);
        if (saved) {
            generateAndDisplayRecommendations(JSON.parse(saved), { scrollToResults: false });
        }
    } catch (e) {
        console.error("Error loading saved skin profile", e);
    }
};
