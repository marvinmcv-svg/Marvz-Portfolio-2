/* ==========================================================================
   Marvz Studio · Pricing overlay
   A sales page built around one restaurant-first offer: the problem, a
   commission calculator, three packages with bonuses, four guarantees, an
   honest comparison, how it works, build your own with monthly care, a live
   quote that opens WhatsApp, and an FAQ.

   Prices are set per market. Bolivia uses its own prices in bolivianos (the
   "bob" values). Every other market is priced from the US$ values ("usd"):
   packages have an explicit price in each market, and add-ons, care plans and
   bonuses are converted with the market's factor and rounded to clean prices.
   Loaded after app.js and uses its globals: lang, CONFIG, PROJECTS, $, $$, esc, track, reduced.
   ========================================================================== */

const PRICING = {
  fx: 11.65,      // Bs per US$, only for the approximate US$ line Bolivian visitors see. Check it every few months.
  slots: 4,       // New projects you take on each month (said in the final call to action).
  cardFee: 0.03,  // Card-processing share the commission calculator subtracts from direct orders.
  base: [1900, 3500], // [US$, Bs] Base site: up to 5 pages, built for phones, fast
  rate: [95, 150],    // [US$, Bs] Hourly rate for changes without a care plan
};

// f converts a US$ price into the market's currency at its local price level (exchange rate × what
// the market pays for comparable work, from the 2026 research). calc scales the calculator sliders.
const MARKETS = {
  US: { cur: "USD", sym: "US$ ", f: 1, en: "United States", es: "Estados Unidos" },
  CA: { cur: "CAD", sym: "CA$ ", f: 1.35, en: "Canada", es: "Canadá" },
  MX: { cur: "MXN", sym: "MX$ ", f: 8.3, en: "Mexico", es: "México" },
  UK: { cur: "GBP", sym: "£", f: 0.82, en: "United Kingdom", es: "Reino Unido" },
  EU: { cur: "EUR", sym: "€", f: 0.92, en: "Europe (euro)", es: "Europa (euro)" },
  AU: { cur: "AUD", sym: "A$ ", f: 1.5, en: "Australia", es: "Australia" },
  BO: { cur: "BOB", sym: "Bs ", f: null, calc: 1.7, en: "Bolivia", es: "Bolivia" },
};
const CUR_NAME = {
  USD: { en: "US dollars", es: "dólares estadounidenses" }, CAD: { en: "Canadian dollars", es: "dólares canadienses" },
  MXN: { en: "Mexican pesos", es: "pesos mexicanos" }, GBP: { en: "pounds sterling", es: "libras esterlinas" },
  EUR: { en: "euros", es: "euros" }, AUD: { en: "Australian dollars", es: "dólares australianos" }, BOB: { en: "bolivianos", es: "bolivianos" },
};

// "popular" is the tab the list opens on; it shows the add-ons marked popular.
const CATS = {
  popular: { en: "Popular", es: "Populares" },
  all: { en: "All", es: "Todo" },
  sales: { en: "Sell more", es: "Vender más" },
  reach: { en: "Get found", es: "Que te encuentren" },
  content: { en: "Content & brand", es: "Contenido y marca" },
  tech: { en: "AI & apps", es: "IA y apps" },
  ops: { en: "Domain & email", es: "Dominio y correo" },
};

// price/monthly: [US$, Bs]. qty = can be added more than once. only = markets where it's offered.
const ADDONS = [
  { id: "shop", cat: "sales", price: [1900, 3500], popular: true,
    en: ["Commission-free online ordering", "Your full menu with photos, options and a cart, for pickup or delivery. No cut of your sales, ever. (Or a store of up to 50 products.)"],
    es: ["Pedidos online sin comisión", "Tu menú completo con fotos, opciones y carrito, para recoger o delivery. Sin comisión sobre tus ventas, nunca. (O una tienda de hasta 50 productos.)"] },
  { id: "booking", cat: "sales", price: [1200, 1800], popular: true,
    en: ["Online booking + no-show protection", "Guests pick a time and get reminders, and you can ask for a deposit, which cuts no-shows by around 60%."],
    es: ["Reservas online + anticipo", "El cliente elige el horario y recibe recordatorios, y puedes pedir un anticipo, que reduce las reservas que no llegan en alrededor de un 60%."] },
  { id: "qr", cat: "sales", price: [790, 1900], popular: true,
    en: ["Online payments", "Cards, Apple Pay and Google Pay (and QR in Bolivia). Get paid before the order leaves the kitchen. Processor fees apply."],
    es: ["Cobros online", "Tarjeta, Apple Pay y Google Pay (y QR en Bolivia). Cobra antes de que el pedido salga de la cocina. Aplican comisiones de la pasarela."] },
  { id: "whatsapp", cat: "sales", price: [490, 900],
    en: ["Orders & bookings to your phone", "Every order or booking arrives on WhatsApp, already written out, so nothing gets lost in the rush."],
    es: ["Pedidos y reservas a tu celular", "Cada pedido o reserva te llega por WhatsApp, ya escrito, para que nada se pierda en plena hora pico."] },
  { id: "giftcards", cat: "sales", price: [790, 1500],
    en: ["Digital gift cards", "Sell gift cards online, delivered by email. Cash in the bank today, a full table tomorrow."],
    es: ["Tarjetas de regalo digitales", "Vende tarjetas de regalo online, entregadas por correo. Ingresos hoy, una mesa llena mañana."] },
  { id: "events", cat: "sales", price: [590, 900],
    en: ["Events & private dining", "A page and enquiry form for parties, catering and buyouts that sends you the date, headcount and budget."],
    es: ["Eventos y salones privados", "Una página y un formulario para fiestas, catering y eventos privados que te envía la fecha, el número de personas y el presupuesto."] },
  { id: "seo", cat: "reach", price: [690, 1100], popular: true,
    en: ["Local SEO + Google Business Profile", "Show up on the map when people nearby search for what you serve, with a profile that gets the click."],
    es: ["SEO local + perfil de Google", "Aparece en el mapa cuando la gente cerca busca lo que sirves, con un perfil que se lleva el clic."] },
  { id: "reviews", cat: "reach", price: [390, 600], popular: true,
    en: ["Google review booster", "QR codes for tables and receipts that take guests straight to your Google review form. More stars, more clicks."],
    es: ["Impulso de reseñas en Google", "Códigos QR para mesas y cuentas que llevan al cliente directo a dejar su reseña en Google. Más estrellas, más clics."] },
  { id: "lang", cat: "reach", price: [390, 700], qty: true,
    en: ["Extra language", "Win tourists and expats. Each language fully translated and ready for Google."],
    es: ["Idioma adicional", "Gánate a turistas y extranjeros. Cada idioma traducido por completo y listo para Google."] },
  { id: "seoMo", cat: "reach", price: [0, 0], monthly: [490, 900],
    en: ["Monthly SEO", "Two articles a month, ongoing tuning and a ranking report."],
    es: ["SEO mensual", "Dos artículos al mes, ajustes continuos y un reporte de posiciones."] },
  { id: "analytics", cat: "reach", price: [290, 450],
    en: ["Analytics + Meta Pixel", "See where guests come from and which posts and ads bring you orders."],
    es: ["Analítica + Píxel de Meta", "Ve de dónde llegan tus clientes y qué publicaciones y anuncios te traen pedidos."] },
  { id: "pages", cat: "content", price: [190, 350], qty: true,
    en: ["Extra page", "Add pages beyond the five in the base site."],
    es: ["Página extra", "Suma páginas a las cinco del sitio base."] },
  { id: "copy", cat: "content", price: [790, 1200],
    en: ["Professional copywriting", "Menu descriptions and five pages of copy written to sell and ready for Google. You don't write a word."],
    es: ["Redacción profesional", "Descripciones del menú y cinco páginas de textos que venden, listos para Google. Tú no escribes nada."] },
  { id: "blog", cat: "content", price: [490, 800],
    en: ["Blog / news", "Post specials, events and news yourself, and give Google more to find."],
    es: ["Blog / noticias", "Publica promociones, eventos y noticias tú mismo, y dale a Google más para encontrar."] },
  { id: "story", cat: "content", price: [1900, 2400],
    en: ["Scroll storytelling & motion", "Cinematic scrolling and animation, like Haras La Alhambra and AMÉ Specialty Coffee."],
    es: ["Storytelling y animación", "Scroll cinematográfico y animaciones, como en Haras La Alhambra y AMÉ Specialty Coffee."] },
  { id: "brand", cat: "content", price: [1900, 2800],
    en: ["Brand identity", "Logo, colors, fonts and a short brand guide."],
    es: ["Identidad de marca", "Logo, colores, tipografías y un mini manual de marca."] },
  { id: "video", cat: "content", price: [0, 2500], only: ["BO"],
    en: ["Hero video", "A half-day shoot and a 30–60 second film for your homepage."],
    es: ["Video de portada", "Medio día de rodaje y un video de 30–60 segundos para tu portada."] },
  { id: "ai", cat: "tech", price: [1290, 2900], monthly: [69, 290], popular: true,
    en: ["AI host", "Answers questions about the menu, allergens, hours and bookings 24/7 in any language, then hands off to you."],
    es: ["Anfitrión con IA", "Responde sobre el menú, alérgenos, horarios y reservas 24/7 en cualquier idioma, y luego te pasa la conversación."] },
  { id: "wabot", cat: "tech", price: [1900, 3900], monthly: [149, 550],
    en: ["AI WhatsApp bot", "Replies to your WhatsApp chats on the official API. Meta's message fees apply."],
    es: ["Bot de WhatsApp con IA", "Responde tus chats de WhatsApp en la API oficial. Aplican las tarifas de Meta por mensaje."] },
  { id: "pwa", cat: "tech", price: [690, 1600],
    en: ["Installable app", "Regulars add you to their home screen like an app, and you can send them offers."],
    es: ["App instalable", "Tus clientes frecuentes te agregan a su pantalla de inicio como una app, y puedes enviarles promociones."] },
  { id: "cms", cat: "tech", price: [790, 1500],
    en: ["Edit-it-yourself panel", "Change dishes, prices, photos and hours from your phone, without calling anyone."],
    es: ["Panel autoadministrable", "Cambia platos, precios, fotos y horarios desde tu celular, sin llamar a nadie."] },
  { id: "domain", cat: "ops", price: [190, 950],
    en: ["Domain + business email", "Your own domain, SSL and @yourrestaurant email. Renews yearly."],
    es: ["Dominio + correos", "Tu propio dominio, SSL y correos @turestaurante. Se renueva cada año."] },
];

// price: [US$, Bs] a month. The "none" line shows the hourly rate instead.
const CARE = [
  { id: "none", price: [0, 0], en: ["No plan"], es: ["Sin plan"] },
  { id: "basic", price: [129, 350], en: ["Basic Care", "Hosting, backups, security updates and 1 hour of changes a month"], es: ["Cuidado Básico", "Hosting, backups, seguridad y 1 hora de cambios al mes"] },
  { id: "pro", price: [249, 690], en: ["Pro Care", "Everything in Basic, plus 3 hours of changes, a monthly report and priority WhatsApp support"], es: ["Cuidado Pro", "Todo lo de Básico, más 3 horas de cambios, reporte mensual y soporte prioritario por WhatsApp"] },
  { id: "partner", price: [449, 1290], en: ["Growth Partner", "6 hours a month, ongoing improvements and a new promo page every month"], es: ["Socio de Crecimiento", "6 horas al mes, mejoras continuas y una página de promoción nueva cada mes"] },
];

// Free with packages, never sold separately. value: [US$, Bs], shown as what the bonus is worth.
const BONUSES = {
  qrkit: { value: [250, 400],
    en: ["Table QR kit", "Print-ready table cards and stickers that open your menu, ordering, booking and reviews."],
    es: ["Kit QR para mesas", "Tarjetas y stickers listos para imprimir que abren tu menú, pedidos, reservas y reseñas."] },
  launch: { value: [450, 700],
    en: ["Launch promo pack", "10 ready-to-post graphics and captions that announce your new site, ordering and booking."],
    es: ["Pack de lanzamiento", "10 piezas listas para publicar, con sus textos, que anuncian tu web, tus pedidos y tus reservas."] },
  switch: { value: [350, 500],
    en: ["App-to-direct switch kit", "Bag inserts and a short script that move your delivery-app regulars to ordering direct."],
    es: ["Kit para salir de las apps", "Volantes para las bolsas y un guion corto que llevan a tus clientes de las apps a pedirte directo."] },
  calls: { value: [600, 900],
    en: ["Growth calls", "Three one-hour strategy calls in your first six months, to turn the numbers into more covers."],
    es: ["Llamadas de crecimiento", "Tres llamadas de estrategia de una hora en tus primeros seis meses, para convertir los números en más cubiertos."] },
};

// price: explicit per market. items: add-on id → quantity included (used for the quote and the
// "bought separately" value). en/es: [name, promise, best for, highlights[]].
// caseSlug links a case study built at this level. promise: true adds the Full-House Promise.
const PACKAGES = [
  { id: "presence", price: { US: 2900, CA: 3900, MX: 24900, UK: 2400, EU: 2700, AU: 4400, BO: 4900 },
    careId: "basic", careMonths: 1, aiMonths: 0, plan: 2, weeks: "2–3", bonuses: ["qrkit"],
    items: { whatsapp: 1, seo: 1, analytics: 1, cms: 1, reviews: 1 },
    en: ["Presence", "Get found. Get chosen.", "New restaurants, cafés and anyone whose website is a PDF menu or a Facebook page.",
      ["A fast site that looks great on every phone", "A menu you update yourself in seconds", "Show up on Google Search and Google Maps", "Orders and bookings straight to your phone", "QR codes that turn happy guests into Google reviews"]],
    es: ["Presencia", "Que te encuentren. Que te elijan.", "Restaurantes nuevos, cafeterías y quien tiene como web un menú en PDF o una página de Facebook.",
      ["Un sitio rápido que se ve increíble en cualquier celular", "Un menú que actualizas tú mismo en segundos", "Aparece en Google y en Google Maps", "Pedidos y reservas directo a tu celular", "Códigos QR que convierten clientes felices en reseñas de Google"]] },
  { id: "fullhouse", price: { US: 5900, CA: 7900, MX: 49900, UK: 4900, EU: 5400, AU: 8900, BO: 10900 },
    careId: "pro", careMonths: 3, aiMonths: 0, plan: 2, weeks: "4–5", featured: true, promise: true, caseSlug: "fogo-de-chao",
    bonuses: ["qrkit", "launch", "switch"],
    items: { pages: 3, lang: 1, cms: 1, whatsapp: 1, booking: 1, shop: 1, qr: 1, seo: 1, analytics: 1, reviews: 1, copy: 1 },
    en: ["Full House", "Fill tables. Keep 100% of every order.", "Restaurants that take bookings or do takeout and are tired of paying the apps.",
      ["Everything in Presence", "Commission-free online ordering with card payments", "Online booking with deposits that stop no-shows", "Menu and copy written for you, ready for Google", "A second language and 3 extra pages"]],
    es: ["Casa Llena", "Llena mesas. Quédate con el 100% de cada pedido.", "Restaurantes que reciben reservas o venden para llevar y están cansados de pagarle a las apps.",
      ["Todo lo de Presencia", "Pedidos online sin comisión, con cobro con tarjeta", "Reservas online con anticipo, para que nadie te deje la mesa vacía", "Menú y textos escritos por mí, listos para Google", "Un segundo idioma y 3 páginas extra"]] },
  { id: "flagship", price: { US: 11900, CA: 15900, MX: 99900, UK: 9900, EU: 10900, AU: 17900, BO: 21900 },
    careId: "pro", careMonths: 6, aiMonths: 3, plan: 3, weeks: "7–9", promise: true, caseSlug: "haras-la-alhambra",
    bonuses: ["qrkit", "launch", "switch", "calls"],
    items: { pages: 5, lang: 2, cms: 1, shop: 1, qr: 1, whatsapp: 1, booking: 1, story: 1, ai: 1, seo: 1, analytics: 1, copy: 1, brand: 1, pwa: 1, reviews: 1, giftcards: 1, events: 1 },
    en: ["Flagship", "Become the place everyone talks about.", "Destination restaurants, groups and brands that want to own their category.",
      ["Everything in Full House", "A cinematic site that tells your story", "An AI host that answers guests 24/7", "Gift cards, events and private dining", "A full brand identity, 3 languages and an installable app"]],
    es: ["Insignia", "Sé el lugar del que todos hablan.", "Restaurantes de destino, grupos y marcas que quieren liderar su categoría.",
      ["Todo lo de Casa Llena", "Un sitio cinematográfico que cuenta tu historia", "Un anfitrión con IA que responde 24/7", "Tarjetas de regalo, eventos y salones privados", "Identidad de marca completa, 3 idiomas y una app instalable"]] },
];

// Clients whose live work is in the portfolio.
const CLIENTS = ["Hoteles Rosario", "Fogo de Chão", "Ventura Mall", "Helibol", "Rosario Travel", "SPC Impresores", "Haras La Alhambra", "ISOTEK LATAM", "Santa Cruz Cooperative School", "Haciendas Urucú", "Don Corte Fino", "Coded", "Sarumadi", "ACS Calvert", "AMÉ Specialty Coffee", "Bencar", "FiruWalk"];

// Page text. Functions receive what they need: m = money formatter, n = names, etc.
const PT = {
  en: {
    eyebrow: "Pricing",
    title: "Your website should fill tables, <em>not just show the menu.</em>",
    lead: "I build restaurant websites that turn people searching nearby into bookings and commission-free orders. One fixed price. Live in weeks. Yours forever. And if you don't love the design, you don't pay.",
    notResto: "Not a restaurant? The same playbook fills calendars for hotels, clinics, schools and shops.",
    ctaPkgs: "See the offer", ctaCalc: "What are the apps costing me?",
    stats: [[String(PROJECTS.length), "live projects"], ["0%", "commission on your orders"], ["2–9", "weeks to launch"], ["100%", "yours: site, domain and code"]],
    trusted: "Trusted by",

    painEyebrow: "The problem", painTitle: "Every day, your website <em>wins tables or loses them.</em>",
    pains: [
      ["77%", "check your website first", "Most diners look at a restaurant's website before they book or order. Seven in ten say a bad one has put them off going."],
      ["30%", "of each order, gone", "Delivery apps keep up to 30% of every order. On the 3–5% margin most full-service restaurants run on, that's all the profit and then some."],
      ["60%", "fewer no-shows", "Asking for a small deposit when guests book cuts no-shows by around 60%. Without one, you pay for every empty table."],
    ],
    painFoot: "None of this needs a bigger team. It needs a website built to sell.",

    calcEyebrow: "The math", calcTitle: "What are the apps <em>really costing you?</em>",
    calcSub: "Move the sliders and use your own numbers.",
    calcSales: "Your monthly sales through delivery apps", calcRate: "Average commission", calcShare: "Orders you move to your own site",
    calcLost: "You pay the apps every year", calcKeep: "You keep every year by going direct", calcKeepNote: "After card fees of about 3%.",
    calcPay: (n, mo) => (mo <= 1 ? `${n} pays for itself in your first month.` : `${n} pays for itself in about ${mo} months. After that, it's money you keep.`),
    calc3y: (v) => `Over three years, that's ${v} back in your pocket.`,
    calcNone: "No delivery-app sales yet? Then the site's first job is the one that matters most: making sure new guests find you, and pick you.",
    calcCta: (n) => `Get ${n}`,

    pkgEyebrow: "The offer", pkgTitle: "An offer so good, <em>saying no costs more.</em>",
    pkgSub: "Every package costs less than its parts, comes with free bonuses and is backed by my guarantees. You keep the site, the domain and every customer.",
    market: "Prices for",
    bestFor: "Best for", featured: "Most popular", save: (p) => `Save ${p}%`, valueWas: "if bought separately",
    pay2: (v) => `Or 2 payments of ${v}`, pay3: (v) => `Or 3 payments, starting at ${v}`, weeks: (w) => `Live in ${w} weeks`,
    bonusTitle: (v) => `Free bonuses, worth ${v}`, bonus: "Bonus",
    guar: (full) => (full ? "Love-It + On-Time guarantees + Full-House Promise" : "Love-It + On-Time guarantees"),
    careIncl: (n, c) => `${n} ${n === 1 ? "month" : "months"} of ${c} included`, aiIncl: (n) => `${n} months of AI usage included`, monthsIncl: (n) => `${n} ${n === 1 ? "month" : "months"} included`,
    showAll: (n) => `Show all ${n} add-ons`,
    seeAll: (n) => `See all ${n} things included`, example: "See one I built", choose: (n) => `Choose ${n}`, chosen: "Added to your quote ✓",

    gEyebrow: "Zero risk", gTitle: "I take the risk. <em>You keep the upside.</em>", gSub: "Most web designers ask you to trust them. I put it in writing.",
    guarantees: [
      ["The Love-It Guarantee", "You see and approve your homepage design before I build the rest. If you don't love it after two rounds of changes, I refund your deposit in full. No awkward conversations."],
      ["The On-Time Guarantee", "We agree on a launch date before we start. If I miss it for reasons on my side, you get a month of care free for every week I'm late."],
      ["The Full-House Promise", "On Full House and Flagship: if, 90 days after launch, the site isn't bringing you more direct orders, bookings or messages than before, I keep working on it for free, for up to 90 more days, until it is.", "Your part: link the site from your Google profile and Instagram, and put the QR kit on your tables. That's it."],
      ["Yours, forever", "No lock-in and no cut of your sales. The site, the domain, the code and your customer list belong to you, even if we stop working together."],
    ],

    cmpEyebrow: "Your options", cmpTitle: "Every way to get a restaurant website, <em>side by side.</em>",
    cmpCols: (n) => ["", "Do it yourself", "Restaurant platform", "Agency", `Marvz · ${n}`],
    cmpRows: (m, full, care) => [
      ["Upfront", "Your nights and weekends", `${m(0)}–${m(1000)} setup`, `${m(8000)}–${m(25000)}`, full],
      ["Every month", `${m(16)}–${m(60)}`, `${m(159)}–${m(499)}`, `${m(100)}–${m(500)}`, `3 months included, then from ${care}`],
      ["Cut of each order", "Card fees", "Per-order fees + card fees", "None", "None. Just card fees."],
      ["Who owns it", "The site builder", "The platform", "You", "You, 100%"],
      ["Live in", "Whenever you finish", "1–2 weeks", "2–4 months", "4–5 weeks"],
    ],
    cmpNote: "Typical published 2026 prices, converted to your currency and rounded. Platform fees vary by plan and order volume.",

    howEyebrow: "How it works", howTitle: "From first message <em>to full house.</em>",
    how: [
      ["Tell me about your place", "Pick a package or build your own, and send it on WhatsApp. It takes two minutes. Prefer a video call? Just say so."],
      ["Get a plan and a fixed price", "Usually within a day, you get a plan, a launch date and a price that won't change. No hourly billing, no surprises."],
      ["Approve the design, then I build", "Pay the deposit and you'll see your homepage within a week or two. You approve it before I build the rest."],
      ["Launch and fill tables", "Your site goes live in 2 to 9 weeks with care included, and I keep tuning it from the numbers."],
    ],

    buildEyebrow: "Build your own", buildTitle: "Need something different? <em>Build your own.</em>",
    buildSub: (b) => `Start from a package or from the base site (up to 5 pages, built for phones, ${b}) and add only what moves the needle for you.`,
    careTitle: "Monthly care", careSub: "Hosting, security, backups and real changes by a real person, so your site stays fast and your menu stays current. Every package includes the first months free.",
    careNone: (r) => `Changes billed at ${r} an hour`,
    add: "Add", added: "Added", included: "Included", each: "each", mo: "/mo",
    quote: "Your quote", baseFull: "Base site (up to 5 pages, built for phones)", pkgLine: (n) => `${n} package`,
    upTo: (n) => `${n}× `, empty: "Just the base site so far. Pick a package or add what you need.",
    oneTime: "One-time", monthly: "Monthly", fromMonth: (n) => `from month ${n}`, rushLabel: "Rush delivery (+25%)", rush: "Rush delivery",
    payment: "Payment", plan2: "50% upfront / 50% at launch", plan3: "40% / 30% / 30%", total: "Project total", deposit: "Deposit to start",
    send: "Send my quote on WhatsApp", copy: "Copy quote", copied: "Quote copied", pkgLoaded: "Package added to your quote", remove: "Remove",
    custom: "<strong>Need a custom system?</strong> Apps, booking engines and systems like RestoBar OS are quoted separately.", customBtn: "Tell me about it",

    faqEyebrow: "Questions", faqTitle: "Good questions, <em>straight answers.</em>",
    faq: (x) => [
      ["How is this priced below an agency?", "You work with one person, not a team of account managers. I'm based in Santa Cruz, Bolivia, and work remotely with restaurants across the Americas, the UK, Europe and Australia. You get agency-level work without paying for the agency."],
      ["How long does it take?", "Presence takes 2–3 weeks, Full House 4–5 and Flagship 7–9. Need it sooner? Rush delivery is 25% extra."],
      ["How does working remotely work?", "A kick-off video call, design reviews on screen, and updates on WhatsApp or email, at times that suit your time zone. You pay in your own currency, by card or international transfer."],
      ["Do I have to leave Uber Eats or DoorDash?", "No. Keep them for discovery. The site's job is to move your regulars to ordering direct, where you keep the 15–30% the apps would have taken."],
      ["Will it work with my booking or POS system?", "Usually. I can link or embed the system you already use (OpenTable, Resy, SevenRooms, Square, Toast and others), or build booking and ordering into the site. Tell me what you use and I'll confirm before you pay."],
      ["What do I need to bring?", "Your logo, your menu and some photos. No good photos? I'll send a shot list you can follow with a phone or give to a local photographer. No logo? Add Brand identity. Copywriting is included in Full House and Flagship."],
      ["Is hosting included?", `Yes, for the months of care in your package. After that, care starts at ${x.basic} a month. Or skip the plan and pay ${x.rate} an hour for changes.`],
      ["Can I update the menu myself?", "Yes. Every package includes a simple panel to change dishes, prices, photos and hours from your phone."],
      ["Do prices include tax?", x.bo ? "No. Prices don't include VAT (factura), payment-gateway fees or Meta's WhatsApp message fees." : "No. Prices exclude any VAT, GST or sales tax that applies, plus payment-processor fees."],
      ["What if I need something that isn't listed?", "Systems, apps and special integrations are quoted separately, like RestoBar OS, the restaurant system I built. Tell me what you need and I'll put together a plan."],
    ],

    finalTitle: "Every week without it, <em>the apps keep your margin.</em>",
    finalText: (s) => `I only take on ${s} new projects a month, so each one gets my full attention. Send me a message and I'll tell you honestly which package fits, even if it's the smallest one.`,
    finalBtn: "Claim a spot on WhatsApp", finalMsg: "Hi Marvz! 👋 I'd like to claim a spot. Can you help me choose a package for my restaurant?",
    fine: (x) => `Prices are in ${x.cur} for ${x.market}${x.bo ? " and don't include VAT (factura)" : " and exclude any VAT, GST or sales tax that applies"}. They don't include payment-processor fees or Meta's WhatsApp message fees.${x.bo ? " US$ amounts are approximate and follow the exchange rate." : ""} Sources: diners checking websites, MGH survey of 1,101 US adults; delivery commissions, DoorDash and Uber Eats published plans (2026); deposits and no-shows, OpenTable; restaurant margins, 2026 US industry benchmarks; DIY, platform and agency prices, published 2026 pricing.`,
    view: "View",
    waHead: "Hi Marvz! 👋", waWant: "*I'd like a quote for this project:*", waUsd: "approx.", waMarket: "Prices for",
  },
  es: {
    eyebrow: "Precios",
    title: "Tu web debería llenar mesas, <em>no solo mostrar el menú.</em>",
    lead: "Construyo webs para restaurantes que convierten a la gente que busca cerca en reservas y pedidos sin comisión. Un precio fijo. En línea en semanas. Tuya para siempre. Y si no te encanta el diseño, no pagas.",
    notResto: "¿No tienes un restaurante? La misma fórmula llena agendas de hoteles, clínicas, colegios y tiendas.",
    ctaPkgs: "Ver la oferta", ctaCalc: "¿Cuánto me cuestan las apps?",
    stats: [[String(PROJECTS.length), "proyectos en línea"], ["0%", "de comisión en tus pedidos"], ["2–9", "semanas al lanzamiento"], ["100%", "tuyo: web, dominio y código"]],
    trusted: "Confían en mí",

    painEyebrow: "El problema", painTitle: "Cada día, tu web <em>gana mesas o las pierde.</em>",
    pains: [
      ["77%", "revisa tu web primero", "La mayoría de los comensales mira la web de un restaurante antes de reservar o pedir. Siete de cada diez dicen que una web mala les quitó las ganas de ir."],
      ["30%", "de cada pedido, perdido", "Las apps de delivery se quedan con hasta el 30% de cada pedido. Con el margen de 3–5% con el que trabaja la mayoría de los restaurantes, eso es toda la ganancia y más."],
      ["60%", "menos mesas vacías", "Pedir un pequeño anticipo al reservar reduce en alrededor de un 60% las reservas que no llegan. Sin él, cada mesa vacía la pagas tú."],
    ],
    painFoot: "Nada de esto requiere más personal. Requiere una web hecha para vender.",

    calcEyebrow: "Los números", calcTitle: "¿Cuánto te cuestan <em>de verdad las apps?</em>",
    calcSub: "Mueve los controles y usa tus propios números.",
    calcSales: "Tus ventas mensuales por apps de delivery", calcRate: "Comisión promedio", calcShare: "Pedidos que pasas a tu propia web",
    calcLost: "Le pagas a las apps cada año", calcKeep: "Te quedas cada año vendiendo directo", calcKeepNote: "Después de comisiones de tarjeta de alrededor del 3%.",
    calcPay: (n, mo) => (mo <= 1 ? `${n} se paga solo en tu primer mes.` : `${n} se paga solo en unos ${mo} meses. Desde ahí, es dinero que te quedas.`),
    calc3y: (v) => `En tres años, son ${v} de vuelta en tu bolsillo.`,
    calcNone: "¿Todavía no vendes por apps? Entonces el primer trabajo de la web es el más importante: que los clientes nuevos te encuentren y te elijan.",
    calcCta: (n) => `Quiero ${n}`,

    pkgEyebrow: "La oferta", pkgTitle: "Una oferta tan buena <em>que decir que no sale más caro.</em>",
    pkgSub: "Cada paquete cuesta menos que sus partes, trae bonos gratis y está respaldado por mis garantías. La web, el dominio y cada cliente son tuyos.",
    market: "Precios para",
    bestFor: "Ideal para", featured: "El más elegido", save: (p) => `Ahorras ${p}%`, valueWas: "comprando por separado",
    pay2: (v) => `O 2 pagos de ${v}`, pay3: (v) => `O 3 pagos, desde ${v}`, weeks: (w) => `En línea en ${w} semanas`,
    bonusTitle: (v) => `Bonos gratis, valorados en ${v}`, bonus: "Bono",
    guar: (full) => (full ? "Garantías Te Encanta + A Tiempo + Promesa Casa Llena" : "Garantías Te Encanta + A Tiempo"),
    careIncl: (n, c) => `${n} ${n === 1 ? "mes" : "meses"} de ${c} incluido${n === 1 ? "" : "s"}`, aiIncl: (n) => `${n} meses de uso de IA incluidos`, monthsIncl: (n) => `${n} ${n === 1 ? "mes incluido" : "meses incluidos"}`,
    showAll: (n) => `Ver los ${n} add-ons`,
    seeAll: (n) => `Ver las ${n} cosas incluidas`, example: "Mira uno que hice", choose: (n) => `Elegir ${n}`, chosen: "En tu cotización ✓",

    gEyebrow: "Cero riesgo", gTitle: "Yo asumo el riesgo. <em>Tú te quedas con la ganancia.</em>", gSub: "La mayoría de los diseñadores te pide que confíes en ellos. Yo lo pongo por escrito.",
    guarantees: [
      ["Garantía Te Encanta", "Ves y apruebas el diseño de tu portada antes de que construya el resto. Si después de dos rondas de cambios no te encanta, te devuelvo el anticipo completo. Sin conversaciones incómodas."],
      ["Garantía A Tiempo", "Acordamos la fecha de lanzamiento antes de empezar. Si me atraso por causas mías, te regalo un mes de cuidado por cada semana de atraso."],
      ["Promesa Casa Llena", "En Casa Llena e Insignia: si 90 días después del lanzamiento la web no te trae más pedidos directos, reservas o mensajes que antes, sigo trabajando en ella gratis, hasta 90 días más, hasta que lo haga.", "Tu parte: enlazar la web desde tu perfil de Google e Instagram, y poner el kit QR en tus mesas. Nada más."],
      ["Tuya para siempre", "Sin permanencia y sin comisión sobre tus ventas. La web, el dominio, el código y tu lista de clientes son tuyos, aunque dejemos de trabajar juntos."],
    ],

    cmpEyebrow: "Tus opciones", cmpTitle: "Todas las formas de tener la web de tu restaurante, <em>lado a lado.</em>",
    cmpCols: (n) => ["", "Hazlo tú mismo", "Plataforma para restaurantes", "Agencia", `Marvz · ${n}`],
    cmpRows: (m, full, care) => [
      ["Al empezar", "Tus noches y fines de semana", `${m(0)}–${m(1000)} de instalación`, `${m(8000)}–${m(25000)}`, full],
      ["Cada mes", `${m(16)}–${m(60)}`, `${m(159)}–${m(499)}`, `${m(100)}–${m(500)}`, `3 meses incluidos, luego desde ${care}`],
      ["Comisión por pedido", "Comisión de la tarjeta", "Cobro por pedido + tarjeta", "Ninguna", "Ninguna. Solo la de la tarjeta."],
      ["De quién es", "Del constructor de webs", "De la plataforma", "Tuya", "Tuya, al 100%"],
      ["En línea en", "Cuando termines", "1–2 semanas", "2–4 meses", "4–5 semanas"],
    ],
    cmpNote: "Precios publicados habituales en 2026, convertidos a tu moneda y redondeados. Las tarifas de las plataformas varían según el plan y el volumen de pedidos.",

    howEyebrow: "Cómo funciona", howTitle: "Del primer mensaje <em>a la casa llena.</em>",
    how: [
      ["Cuéntame de tu negocio", "Elige un paquete o arma el tuyo y mándamelo por WhatsApp. Te toma dos minutos. ¿Prefieres una videollamada? Solo dímelo."],
      ["Recibe un plan y un precio fijo", "Normalmente en un día tienes un plan, una fecha de lanzamiento y un precio que no cambia. Sin cobro por hora, sin sorpresas."],
      ["Apruebas el diseño y construyo", "Pagas el anticipo y en una o dos semanas ves tu portada. La apruebas antes de que construya el resto."],
      ["Lanzas y llenas mesas", "Tu web sale en 2 a 9 semanas con cuidado incluido, y la sigo afinando con los números."],
    ],

    buildEyebrow: "Arma el tuyo", buildTitle: "¿Necesitas algo distinto? <em>Arma el tuyo.</em>",
    buildSub: (b) => `Parte de un paquete o del sitio base (hasta 5 páginas, pensado para el celular, ${b}) y añade solo lo que de verdad te mueve la aguja.`,
    careTitle: "Cuidado mensual", careSub: "Hosting, seguridad, backups y cambios reales hechos por una persona real, para que tu web siga rápida y tu menú al día. Todo paquete incluye los primeros meses gratis.",
    careNone: (r) => `Cambios a ${r} la hora`,
    add: "Añadir", added: "Añadido", included: "Incluido", each: "c/u", mo: "/mes",
    quote: "Tu cotización", baseFull: "Sitio base (hasta 5 páginas, pensado para el celular)", pkgLine: (n) => `Paquete ${n}`,
    upTo: (n) => `${n}× `, empty: "Por ahora solo el sitio base. Elige un paquete o añade lo que necesites.",
    oneTime: "Pago único", monthly: "Mensual", fromMonth: (n) => `desde el mes ${n}`, rushLabel: "Entrega express (+25%)", rush: "Entrega express",
    payment: "Forma de pago", plan2: "50% anticipo / 50% al publicar", plan3: "40% / 30% / 30%", total: "Total del proyecto", deposit: "Anticipo para empezar",
    send: "Enviar mi cotización por WhatsApp", copy: "Copiar cotización", copied: "Cotización copiada", pkgLoaded: "Paquete añadido a tu cotización", remove: "Quitar",
    custom: "<strong>¿Necesitas un sistema a medida?</strong> Apps, motores de reservas y sistemas como RestoBar OS se cotizan aparte.", customBtn: "Cuéntame",

    faqEyebrow: "Preguntas", faqTitle: "Buenas preguntas, <em>respuestas claras.</em>",
    faq: (x) => [
      ["¿Cómo puede costar menos que una agencia?", "Trabajas con una sola persona, no con un equipo de ejecutivos de cuenta. Estoy en Santa Cruz, Bolivia, y trabajo a distancia con restaurantes de las Américas, el Reino Unido, Europa y Australia. Tienes un trabajo de nivel agencia sin pagar la agencia."],
      ["¿Cuánto tarda?", "Presencia tarda 2–3 semanas, Casa Llena 4–5 e Insignia 7–9. ¿Lo necesitas antes? La entrega express cuesta 25% más."],
      ["¿Cómo funciona trabajar a distancia?", "Una videollamada de inicio, revisiones de diseño en pantalla y novedades por WhatsApp o correo, en horarios que se acomodan a tu zona horaria. Pagas en tu propia moneda, con tarjeta o transferencia internacional."],
      ["¿Tengo que salir de las apps de delivery?", "No. Quédate en ellas para que te descubran. El trabajo de la web es llevar a tus clientes frecuentes a pedirte directo, donde te quedas con el 15–30% que se llevaría la app."],
      ["¿Funciona con mi sistema de reservas o de caja?", "Normalmente sí. Puedo enlazar o integrar el sistema que ya usas (OpenTable, Resy, SevenRooms, Square, Toast y otros), o construir reservas y pedidos dentro de la web. Dime qué usas y te lo confirmo antes de que pagues."],
      ["¿Qué necesito traer?", "Tu logo, tu menú y algunas fotos. ¿No tienes buenas fotos? Te mando una lista de tomas para hacer con el celular o pasarle a un fotógrafo local. ¿No tienes logo? Añade Identidad de marca. La redacción ya viene en Casa Llena e Insignia."],
      ["¿El hosting está incluido?", `Sí, durante los meses de cuidado que trae tu paquete. Después, el cuidado empieza en ${x.basic} al mes. O puedes no tener plan y pagar ${x.rate} la hora por cambios.`],
      ["¿Puedo actualizar el menú yo mismo?", "Sí. Todos los paquetes incluyen un panel sencillo para cambiar platos, precios, fotos y horarios desde tu celular."],
      ["¿Los precios incluyen impuestos?", x.bo ? "No. Los precios no incluyen IVA (factura), comisiones de pasarelas de pago ni las tarifas de Meta por mensaje de WhatsApp." : "No. Los precios no incluyen IVA ni otros impuestos que correspondan, ni las comisiones de la pasarela de pago."],
      ["¿Y si necesito algo que no está en la lista?", "Sistemas, apps e integraciones especiales se cotizan aparte, como RestoBar OS, el sistema para restaurantes que construí. Cuéntame qué necesitas y armo un plan."],
    ],

    finalTitle: "Cada semana sin ella, <em>las apps se quedan con tu margen.</em>",
    finalText: (s) => `Tomo solo ${s} proyectos nuevos al mes, para dar a cada uno toda mi atención. Escríbeme y te digo con honestidad qué paquete te conviene, aunque sea el más chico.`,
    finalBtn: "Reserva tu lugar por WhatsApp", finalMsg: "¡Hola Marvz! 👋 Quiero reservar un lugar. ¿Me ayudas a elegir un paquete para mi restaurante?",
    fine: (x) => `Precios en ${x.cur} para ${x.market}${x.bo ? " y no incluyen IVA (factura)" : " y no incluyen IVA ni otros impuestos que correspondan"}. No incluyen comisiones de pasarelas de pago ni las tarifas de Meta por mensaje de WhatsApp.${x.bo ? " Los montos en US$ son aproximados y siguen el tipo de cambio." : ""} Fuentes: comensales que revisan la web, encuesta de MGH a 1.101 adultos en EE. UU.; comisiones de delivery, planes publicados de DoorDash y Uber Eats (2026); anticipos y reservas que no llegan, OpenTable; márgenes de restaurantes, referencias de la industria en EE. UU. 2026; precios de webs propias, plataformas y agencias, tarifas publicadas en 2026.`,
    view: "Ver",
    waHead: "¡Hola Marvz! 👋", waWant: "*Quiero cotizar este proyecto:*", waUsd: "aprox.", waMarket: "Precios para",
  },
};

/* ========================================================================== */

const P = { mkt: "US", cat: "popular", sel: {}, pkg: null, care: "none", rush: false, plan: 2, calc: null, calcSeen: false };
const pt = (k) => PT[lang][k];
const pAddon = (id) => ADDONS.find((a) => a.id === id);
const pCare = (id) => CARE.find((c) => c.id === id);
const pPkg = (id) => PACKAGES.find((b) => b.id === id);
const mk = () => MARKETS[P.mkt];
const offered = (a) => !a.only || a.only.includes(P.mkt);
const WA_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';

/* ---------- Money ---------- */
// Clean prices: 49, 129 · 390, 1,590 · 15,900. One-time prices from 300 end in 90, monthly ones in 9.
function nice(v, monthly) {
  if (v <= 0) return 0;
  if (v < 100) return Math.max(9, Math.round(v / 10) * 10 - 1);
  if (v < 1000) return monthly || v < 300 ? Math.round(v / 10) * 10 - 1 : Math.round(v / 50) * 50 - 10;
  if (v < 10000) return Math.round(v / 100) * 100 - 10;
  return Math.round(v / 1000) * 1000 - 100;
}
// [US$, Bs] → the price in the current market's currency.
function pv(pair, monthly) {
  if (!pair) return 0;
  if (P.mkt === "BO") return pair[1];
  return mk().f === 1 ? pair[0] : nice(pair[0] * mk().f, monthly);
}
// Rounded to 2 significant figures: for comparison ranges and calculator sliders.
const round2 = (v) => { if (v <= 0) return 0; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };
const scaleF = () => (P.mkt === "BO" ? mk().calc : mk().f);

function money(v, mkt = P.mkt) {
  const m = MARKETS[mkt];
  return m.sym + Math.round(v).toLocaleString(lang === "es" ? "es-BO" : "en-US");
}
// Bolivian visitors also see an approximate US$ total.
const altMoney = (v) => (P.mkt === "BO" ? money(v / PRICING.fx, "US") : "");
const wa = (text) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;

function pkgPrice(b) { return b.price[P.mkt]; }
function bonusValue(b) { return b.bonuses.reduce((s, k) => s + pv(BONUSES[k].value), 0); }
function packageValue(b) {
  let v = pv(PRICING.base);
  for (const [id, q] of Object.entries(b.items)) v += pv(pAddon(id).price) * q;
  v += pv(pCare(b.careId).price, true) * b.careMonths;
  v += pv(pAddon("ai").monthly, true) * b.aiMonths;
  return v;
}

/* ---------- Market: saved choice, ?market= link, time zone, then browser region ---------- */
const EU_CC = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
function detectMarket() {
  try {
    const q = new URLSearchParams(location.search).get("market");
    if (q && MARKETS[q.toUpperCase()]) return q.toUpperCase();
  } catch (e) {}
  try {
    const saved = localStorage.getItem("marvz-market");
    if (saved && MARKETS[saved]) return saved;
  } catch (e) {}
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  if (tz === "America/La_Paz") return "BO";
  if (tz === "Europe/London") return "UK";
  if (tz.startsWith("Australia/")) return "AU";
  if (/^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/.test(tz)) return "MX";
  if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Swift_Current|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Inuvik|Atikokan|Blanc-Sablon)$/.test(tz)) return "CA";
  if (tz.startsWith("Europe/")) return "EU";
  if (/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/.test(tz)) return "US";
  for (const l of navigator.languages || [navigator.language || ""]) {
    const cc = (l.split("-")[1] || "").toUpperCase();
    if (cc === "BO" || cc === "US" || cc === "CA" || cc === "MX" || cc === "AU") return cc;
    if (cc === "GB") return "UK";
    if (EU_CC.includes(cc)) return "EU";
  }
  return "US";
}
function setMarket(id) {
  if (!MARKETS[id] || id === P.mkt) return;
  P.mkt = id;
  P.calc = null;
  for (const a of ADDONS) if (!offered(a)) P.sel[a.id] = 0;
  try { localStorage.setItem("marvz-market", id); } catch (e) {}
  track("Market Switch", { to: id });
  renderPricing();
}
P.mkt = detectMarket();

/* ---------- Calculator ---------- */
function calcDefaults() {
  const f = scaleF();
  return { sales: round2(12000 * f), max: round2(60000 * f), step: round2(500 * f), rate: 25, share: 30 };
}
function calcState() {
  if (!P.calc) { const d = calcDefaults(); P.calc = { sales: d.sales, rate: d.rate, share: d.share }; }
  return P.calc;
}
function renderCalc() {
  const c = calcState(), full = pPkg("fullhouse");
  const lost = c.sales * (c.rate / 100) * 12;
  const keepMo = Math.max(0, c.sales * (c.share / 100) * (c.rate / 100 - PRICING.cardFee));
  $("#cSalesOut").textContent = money(c.sales);
  $("#cRateOut").textContent = c.rate + "%";
  $("#cShareOut").textContent = c.share + "%";
  $("#cLost").textContent = money(lost);
  $("#cKeep").textContent = money(keepMo * 12);
  if (keepMo > 0) {
    const months = Math.ceil(pkgPrice(full) / keepMo);
    $("#cPay").textContent = pt("calcPay")(full[lang][0], months) + " " + pt("calc3y")(money(Math.max(0, keepMo * 36 - pkgPrice(full))));
  } else $("#cPay").textContent = pt("calcNone");
}

/* ---------- Page shell (rebuilt when the language or market changes) ---------- */
function renderShell() {
  const head = (id, eyebrow, title, sub = "") => `
    <header class="psec__head reveal"${id ? ` id="${id}"` : ""}>
      <p class="mono psec__eyebrow"><span class="dot"></span>${eyebrow}</p>
      <h3 class="psec__title">${title}</h3>
      ${sub ? `<p class="psec__sub">${sub}</p>` : ""}
    </header>`;
  const d = calcDefaults(), c = calcState(), full = pPkg("fullhouse");
  const guars = pt("guarantees");
  const cm = (usd) => money(round2(usd * scaleF()));
  const cols = pt("cmpCols")(full[lang][0]);
  const rows = pt("cmpRows")(cm, money(pkgPrice(full)), money(pv(pCare("basic").price, true)) + pt("mo"));
  const marketSel = `<label class="pmarket"><span class="mono">${pt("market")}</span>
    <select id="pMarket">${Object.entries(MARKETS).map(([id, m]) => `<option value="${id}"${id === P.mkt ? " selected" : ""}>${m[lang]} · ${m.sym.trim()}</option>`).join("")}</select></label>`;
  $("#pricingRoot").innerHTML = `
    <section class="phero">
      <p class="mono psec__eyebrow"><span class="dot"></span>${pt("eyebrow")}</p>
      <h2 class="phero__title">${pt("title")}</h2>
      <p class="phero__lead">${pt("lead")}</p>
      <div class="phero__ctas">
        <button class="btn btn--red" type="button" data-pgo="pkgsHead">${pt("ctaPkgs")} ↓</button>
        <button class="btn btn--line" type="button" data-pgo="calcHead">${pt("ctaCalc")}</button>
      </div>
      <p class="phero__note">${pt("notResto")}</p>
      <dl class="pstats">${pt("stats").map(([n, l]) => `<div><dt>${n}</dt><dd class="mono">${l}</dd></div>`).join("")}</dl>
      <div class="ptrust">
        <p class="mono">${pt("trusted")}</p>
        <div class="ptrust__track" aria-hidden="true"><div>${CLIENTS.concat(CLIENTS).map((c) => `<span>${c}</span>`).join("<i>✦</i>")}</div></div>
        <p class="sr-only">${CLIENTS.join(", ")}</p>
      </div>
    </section>

    ${head("", pt("painEyebrow"), pt("painTitle"))}
    <ul class="pains">${pt("pains").map(([n, h, p]) => `<li class="reveal"><b>${n}</b><strong>${h}</strong><span>${p}</span></li>`).join("")}</ul>
    <p class="pains__foot reveal">${pt("painFoot")}</p>

    ${head("calcHead", pt("calcEyebrow"), pt("calcTitle"), pt("calcSub"))}
    <div class="calc reveal">
      <div class="calc__in">
        <label class="calc__field"><span>${pt("calcSales")}</span><output id="cSalesOut"></output>
          <input type="range" id="cSales" min="0" max="${d.max}" step="${d.step}" value="${c.sales}"></label>
        <label class="calc__field"><span>${pt("calcRate")}</span><output id="cRateOut"></output>
          <input type="range" id="cRate" min="5" max="35" step="1" value="${c.rate}"></label>
        <label class="calc__field"><span>${pt("calcShare")}</span><output id="cShareOut"></output>
          <input type="range" id="cShare" min="0" max="100" step="5" value="${c.share}"></label>
      </div>
      <div class="calc__out">
        <div class="calc__lost"><span class="mono">${pt("calcLost")}</span><b id="cLost"></b></div>
        <div class="calc__keep"><span class="mono">${pt("calcKeep")}</span><b id="cKeep"></b><small>${pt("calcKeepNote")}</small></div>
        <p class="calc__pay" id="cPay"></p>
        <button class="btn btn--red" type="button" data-pcalc="fullhouse">${pt("calcCta")(full[lang][0])} →</button>
      </div>
    </div>

    ${head("pkgsHead", pt("pkgEyebrow"), pt("pkgTitle"), pt("pkgSub"))}
    <div class="pkgs__bar">${marketSel}</div>
    <div class="pkgs" id="pkgs"></div>

    ${head("guarHead", pt("gEyebrow"), pt("gTitle"), pt("gSub"))}
    <ul class="guars">${guars.map(([h, p, note], i) => `<li class="reveal${i === 2 ? " guars__star" : ""}"><span class="guars__n mono">0${i + 1}</span><strong>${h}</strong><p>${p}</p>${note ? `<small>${note}</small>` : ""}</li>`).join("")}</ul>

    ${P.mkt === "BO" ? "" : `${head("", pt("cmpEyebrow"), pt("cmpTitle"))}
    <div class="cmp-wrap reveal"><table class="cmp">
      <thead><tr>${cols.map((h, i) => `<th scope="col"${i === 4 ? ' class="is-us"' : ""}>${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr><th scope="row" class="mono">${r[0]}</th>${r.slice(1).map((v, i) => `<td${i === 3 ? ' class="is-us"' : ""}>${v}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <p class="cmp__note">${pt("cmpNote")}</p>`}

    ${head("", pt("howEyebrow"), pt("howTitle"))}
    <ol class="how">${pt("how").map(([h, p], i) => `<li class="reveal"><span class="how__n">0${i + 1}</span><strong>${h}</strong><p>${p}</p></li>`).join("")}</ol>

    ${head("buildHead", pt("buildEyebrow"), pt("buildTitle"), pt("buildSub")(money(pv(PRICING.base))))}
    <div class="pills pricing__filters" id="pFilters"></div>
    <div class="pricing__build">
      <div>
        <div class="addons" id="pGrid"></div>
        <h4 class="mono cares__title">${pt("careTitle")}</h4>
        <p class="cares__sub">${pt("careSub")}</p>
        <div class="cares" id="pCare"></div>
      </div>
      <aside class="quote" id="quote" aria-label="${pt("quote")}">
        <h4 class="mono quote__title">${pt("quote")}</h4>
        <ul class="quote__lines" id="qLines"></ul>
        <div class="quote__row"><span>${pt("oneTime")}</span><b id="qOne"></b></div>
        <div class="quote__row"><span>${pt("monthly")}</span><b id="qMo"></b></div>
        <div class="quote__row quote__opt">
          <span>${pt("rushLabel")}</span>
          <button class="switch" type="button" role="switch" id="qRush" aria-checked="false" aria-label="${pt("rushLabel")}"></button>
        </div>
        <div class="quote__row quote__opt">
          <span>${pt("payment")}</span>
          <div class="lang" role="group" aria-label="${pt("payment")}">
            <button type="button" data-pplan="2" aria-pressed="true">50/50</button>
            <button type="button" data-pplan="3" aria-pressed="false">40/30/30</button>
          </div>
        </div>
        <div class="quote__total">
          <span class="mono">${pt("total")}</span>
          <b id="qTotal"></b>
          <small id="qOneAlt"></small>
          <small id="qDeposit"></small>
        </div>
        <a class="btn btn--wa" id="qWa" href="#" target="_blank" rel="noopener">${WA_ICON}<span>${pt("send")}</span></a>
        <button class="link mono quote__copy" type="button" id="qCopy">${pt("copy")}</button>
        <div class="quote__custom">
          <p>${pt("custom")}</p>
          <button class="link mono" type="button" data-open="contact">${pt("customBtn")} →</button>
        </div>
      </aside>
    </div>

    ${head("", pt("faqEyebrow"), pt("faqTitle"))}
    <div class="faq">${pt("faq")({ basic: money(pv(pCare("basic").price, true)), rate: money(pv(PRICING.rate, true)), bo: P.mkt === "BO" }).map(([q, a]) => `<details class="reveal"><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>

    <section class="pfinal reveal">
      <div>
        <h3>${pt("finalTitle")}</h3>
        <p>${pt("finalText")(PRICING.slots)}</p>
      </div>
      <a class="btn btn--wa" id="pHelp" href="${wa(pt("finalMsg"))}" target="_blank" rel="noopener">${WA_ICON}<span>${pt("finalBtn")}</span></a>
    </section>
    <p class="pricing__fine">${pt("fine")({ cur: CUR_NAME[mk().cur][lang], market: mk()[lang], bo: P.mkt === "BO" })}</p>

    <div class="quote-dock" aria-hidden="true">
      <div><small class="mono">${pt("quote")}</small><b id="qDock"></b></div>
      <button class="btn btn--red" type="button" data-pgo="quote" tabindex="-1">${pt("view")}</button>
    </div>
    <div class="ptoast" id="pToast" role="status"></div>`;
  observeReveal();
  quoteObs.disconnect();
  quoteObs.observe($("#quote"));
}

/* ---------- Dynamic parts ---------- */
function renderPackages() {
  $("#pkgs").innerHTML = PACKAGES.map((b) => {
    const [name, promise, bestFor, highlights] = b[lang];
    const price = pkgPrice(b), value = packageValue(b), pct = Math.round((1 - price / value) * 100), on = P.pkg === b.id;
    const careLine = pt("careIncl")(b.careMonths, pCare(b.careId)[lang][0]);
    const extras = [careLine].concat(b.aiMonths ? [pt("aiIncl")(b.aiMonths)] : []);
    const all = [pt("baseFull")].concat(Object.entries(b.items).map(([id, q]) => (q > 1 ? pt("upTo")(q) : "") + pAddon(id)[lang][0]), extras,
      b.bonuses.map((k) => `${pt("bonus")}: ${BONUSES[k][lang][0]}`));
    return `<article class="pkg reveal${b.featured ? " pkg--featured" : ""}${on ? " is-on" : ""}">
      ${b.featured ? `<span class="pkg__badge mono">★ ${pt("featured")}</span>` : ""}
      <h4 class="pkg__name">${name}</h4>
      <p class="pkg__promise">${promise}</p>
      <p class="pkg__price"><b>${money(price)}</b></p>
      <p class="pkg__value mono"><span class="pkg__save">${pt("save")(pct)}</span> <s>${money(value)}</s> ${pt("valueWas")}</p>
      <p class="pkg__terms">${b.plan === 2 ? pt("pay2")(money(price / 2)) : pt("pay3")(money(price * 0.4))}</p>
      <p class="pkg__weeks"><span aria-hidden="true">⚡</span> ${pt("weeks")(b.weeks)}</p>
      <ul class="pkg__list">${highlights.map((i) => `<li>${i}</li>`).join("")}${extras.map((i) => `<li class="is-gift">${i}</li>`).join("")}</ul>
      <div class="pkg__bonus">
        <p class="mono">${pt("bonusTitle")(money(bonusValue(b)))}</p>
        <ul>${b.bonuses.map((k) => `<li><span>${BONUSES[k][lang][0]}</span><s>${money(pv(BONUSES[k].value))}</s></li>`).join("")}</ul>
      </div>
      <p class="pkg__guar mono"><span aria-hidden="true">◆</span> ${pt("guar")(!!b.promise)}</p>
      <p class="pkg__for"><span class="mono">${pt("bestFor")}</span> ${bestFor}</p>
      <details class="pkg__all"><summary class="mono">${pt("seeAll")(all.length)}</summary><ul>${all.map((i) => `<li>${i}</li>`).join("")}</ul></details>
      <button class="btn pkg__cta ${b.featured ? "btn--red" : on ? "btn--cream" : "btn--line"}" type="button" data-pkg="${b.id}" aria-pressed="${on}">${on ? pt("chosen") : pt("choose")(name) + " →"}</button>
      ${b.caseSlug ? `<a class="pkg__case mono" href="/work/${b.caseSlug}/${lang === "es" ? "es/" : ""}">${pt("example")}: ${PROJECTS.find((p) => p.slug === b.caseSlug).name.replace(" Ventura Sur", "")} ↗</a>` : ""}
    </article>`;
  }).join("");
}

function renderFilters() {
  $("#pFilters").innerHTML = Object.entries(CATS).map(([k, v]) =>
    `<button class="pill pill--btn" type="button" data-pcat="${k}" aria-pressed="${P.cat === k}">${v[lang]}</button>`).join("");
}

function addonPrice(a) {
  let h = "";
  const one = pv(a.price), mo = pv(a.monthly, true);
  if (one) h += `<b>${money(one)}</b>${a.qty ? `<span>${pt("each")}</span>` : ""}`;
  if (mo) h += `<b>${one ? "+ " : ""}${money(mo)}</b><span>${pt("mo")}</span>`;
  return h;
}

function renderAddons() {
  const inPkg = P.pkg ? pPkg(P.pkg).items : {};
  const list = ADDONS.filter(offered);
  const shown = list.filter((a) => P.cat === "all" || a.cat === P.cat || (P.cat === "popular" && a.popular));
  $("#pGrid").innerHTML = shown.map((a) => {
    const [name, line] = a[lang];
    const q = P.sel[a.id] || 0, incl = inPkg[a.id] || 0, on = q + incl > 0;
    let ctl;
    if (a.qty) ctl = `<div class="stepper stepper--sm" role="group" aria-label="${esc(name)}">
        <button type="button" data-pdec="${a.id}" aria-label="−"${q ? "" : " disabled"}>−</button>
        <output>${q + incl}</output>
        <button type="button" data-pinc="${a.id}" aria-label="+">+</button></div>`;
    else if (incl) ctl = `<span class="addon__incl mono">✓ ${pt("included")}</span>`;
    else ctl = `<button class="addon__tog${q ? " is-on" : ""}" type="button" data-ptog="${a.id}" aria-pressed="${!!q}">${q ? "✓ " + pt("added") : "+ " + pt("add")}</button>`;
    return `<article class="addon${on ? " is-on" : ""}">
      <div class="addon__main">
        <h5 class="addon__name">${name}</h5>
        <p class="addon__line">${line}</p>
      </div>
      <div class="addon__foot"><p class="addon__price">${addonPrice(a)}</p>${ctl}</div>
    </article>`;
  }).join("") + (P.cat === "popular" ? `<button class="addons__more mono" type="button" data-pcat="all">${pt("showAll")(list.length)} →</button>` : "");
}

function renderCare() {
  $("#pCare").innerHTML = CARE.map((c) => {
    const on = activeCare() === c.id, price = pv(c.price, true);
    return `<button class="care${on ? " is-on" : ""}" type="button" data-pcare="${c.id}" aria-pressed="${on}">
      <span class="mono">${c[lang][0]}</span>
      <b>${price ? money(price) + `<small>${pt("mo")}</small>` : "—"}</b>
      <span class="care__desc">${c.id === "none" ? pt("careNone")(money(pv(PRICING.rate, true))) : c[lang][1]}</span></button>`;
  }).join("");
}

// With a package and no plan picked, the package's plan applies.
function activeCare() {
  return P.pkg && P.care === "none" ? pPkg(P.pkg).careId : P.care;
}

function calc() {
  const b = P.pkg ? pPkg(P.pkg) : null;
  const lines = [];
  let one = 0, mo = 0;
  if (b) {
    one += pkgPrice(b);
    lines.push({ n: pt("pkgLine")(b[lang][0]), v: pkgPrice(b) });
    for (const [id, q] of Object.entries(b.items)) {
      const a = pAddon(id);
      lines.push({ n: (q > 1 ? pt("upTo")(q) : "") + a[lang][0], inc: true });
      mo += pv(a.monthly, true);
    }
    for (const k of b.bonuses) lines.push({ n: `${pt("bonus")}: ${BONUSES[k][lang][0]}`, inc: true });
  } else {
    one += pv(PRICING.base);
    lines.push({ n: pt("baseFull"), v: pv(PRICING.base) });
  }
  for (const [id, q] of Object.entries(P.sel)) {
    if (!q) continue;
    const a = pAddon(id);
    const v = pv(a.price) * q, m = pv(a.monthly, true) * q;
    one += v;
    mo += m;
    lines.push({ id, n: (q > 1 ? pt("upTo")(q) : "") + a[lang][0], v, m });
  }
  const care = pCare(activeCare()), carePrice = pv(care.price, true);
  if (carePrice) {
    mo += carePrice;
    lines.push({ n: care[lang][0] + (b && care.id === b.careId ? ` · ${pt("monthsIncl")(b.careMonths)}` : ""), m: carePrice });
  }
  const rush = P.rush ? Math.round(one * 0.25) : 0;
  if (rush) { lines.push({ n: `${pt("rush")} +25%`, v: rush }); one += rush; }
  const startMo = b ? Math.max(b.careMonths, b.aiMonths) + 1 : 0;
  return { one, mo, lines, startMo };
}

function renderQuote() {
  const { one, mo, lines, startMo } = calc();
  $("#qLines").innerHTML = lines.map((l) => `<li class="${l.inc ? "is-inc" : ""}">
      <span>${l.inc ? "↳ " : ""}${esc(l.n)}${l.id ? ` <button class="qline__x" type="button" data-prm="${l.id}" aria-label="${pt("remove")}">✕</button>` : ""}</span>
      <span>${l.v != null ? money(l.v) + (l.m ? `<small> + ${money(l.m)}${pt("mo")}</small>` : "") : l.m ? money(l.m) + pt("mo") : pt("included")}</span></li>`).join("") +
    (lines.length < 2 && !P.pkg ? `<li class="qline__empty">${pt("empty")}</li>` : "");
  $("#qOne").textContent = money(one);
  $("#qTotal").textContent = money(one);
  $("#qOneAlt").textContent = P.mkt === "BO" ? "≈ " + altMoney(one) : "";
  $("#qOneAlt").hidden = P.mkt !== "BO";
  $("#qMo").innerHTML = mo ? `${money(mo)}<small>${pt("mo")}${startMo ? " · " + pt("fromMonth")(startMo) : ""}</small>` : "—";
  $("#qDeposit").textContent = `${pt("deposit")}: ${money(P.plan === 2 ? one * 0.5 : one * 0.4)}`;
  $("#qRush").setAttribute("aria-checked", String(P.rush));
  $$("[data-pplan]").forEach((x) => x.setAttribute("aria-pressed", String(+x.dataset.pplan === P.plan)));
  $("#qWa").href = wa(quoteText());
  $("#qDock").textContent = money(one);
  pricingEl.classList.toggle("has-quote", !!P.pkg || Object.values(P.sel).some(Boolean));
}

function quoteText() {
  const { one, mo, lines, startMo } = calc();
  const rows = lines.map((l) => (l.inc ? "   ↳ " : "• ") + l.n +
    (l.v != null ? ` — ${money(l.v)}` : l.m ? ` — ${money(l.m)}${pt("mo")}` : "") +
    (l.v != null && l.m ? ` + ${money(l.m)}${pt("mo")}` : ""));
  return [
    pt("waHead"), pt("waWant"), "", ...rows, "",
    `*${pt("oneTime")}:* ${money(one)}${P.mkt === "BO" ? ` (${pt("waUsd")} ${altMoney(one)})` : ""}`,
    mo ? `*${pt("monthly")}:* ${money(mo)}${pt("mo")}${startMo ? ` (${pt("fromMonth")(startMo)})` : ""}` : null,
    `*${pt("payment")}:* ${P.plan === 2 ? pt("plan2") : pt("plan3")}`,
    `*${pt("waMarket")}:* ${mk()[lang]} (${mk().sym.trim()})`,
  ].filter((x) => x !== null).join("\n");
}

function renderPricing() {
  renderShell();
  renderDynamic();
}
function renderDynamic() {
  renderPackages();
  renderFilters();
  renderAddons();
  renderCare();
  renderQuote();
  renderCalc();
  observeReveal();
}

/* ---------- Motion: fade sections in as they scroll into view ---------- */
const pricingEl = $("#pricing");
const revealObs = new IntersectionObserver((es) => es.forEach((en) => {
  if (en.isIntersecting) { en.target.classList.add("is-in"); revealObs.unobserve(en.target); }
}), { root: pricingEl, threshold: 0.08 });
function observeReveal() {
  $$("#pricing .reveal:not(.is-in)").forEach((el) => (reduced ? el.classList.add("is-in") : revealObs.observe(el)));
}

/* ---------- Events ---------- */
function toastP(msg) {
  const el = $("#pToast");
  el.textContent = msg;
  el.classList.add("is-on");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("is-on"), 1800);
}

function scrollToEl(id) {
  const el = $("#" + id);
  if (el) pricingEl.scrollTo({ top: el.getBoundingClientRect().top - pricingEl.getBoundingClientRect().top + pricingEl.scrollTop - 70, behavior: reduced ? "auto" : "smooth" });
}

pricingEl.addEventListener("input", (e) => {
  const id = e.target.id;
  if (id !== "cSales" && id !== "cRate" && id !== "cShare") return;
  const c = calcState();
  if (id === "cSales") c.sales = +e.target.value;
  if (id === "cRate") c.rate = +e.target.value;
  if (id === "cShare") c.share = +e.target.value;
  if (!P.calcSeen) { P.calcSeen = true; track("Calculator Used"); }
  renderCalc();
});
pricingEl.addEventListener("change", (e) => {
  if (e.target.id === "pMarket") setMarket(e.target.value);
});

pricingEl.addEventListener("click", (e) => {
  const d = e.target.closest("[data-pcat],[data-ptog],[data-pinc],[data-pdec],[data-pcare],[data-pkg],[data-pcalc],[data-prm],[data-pplan],[data-pgo],#qRush,#qCopy,#qWa,#pHelp");
  if (!d) return;
  const ds = d.dataset;
  if (d.id === "qWa") return track("Quote WhatsApp", { package: P.pkg || "custom", total: calc().one, market: P.mkt });
  if (d.id === "pHelp") return track("Help Me Choose", { market: P.mkt });
  if (ds.pgo) return scrollToEl(ds.pgo);
  if (ds.pcat) { P.cat = ds.pcat; renderFilters(); renderAddons(); return; }
  if (ds.pplan) { P.plan = +ds.pplan; renderQuote(); return; }
  if (d.id === "qRush") { P.rush = !P.rush; renderQuote(); return; }
  if (d.id === "qCopy") { track("Quote Copied", { package: P.pkg || "custom" }); return copyQuote(); }
  if (ds.ptog) P.sel[ds.ptog] = P.sel[ds.ptog] ? 0 : 1;
  if (ds.pinc) P.sel[ds.pinc] = (P.sel[ds.pinc] || 0) + 1;
  if (ds.pdec) P.sel[ds.pdec] = Math.max(0, (P.sel[ds.pdec] || 0) - 1);
  if (ds.prm) P.sel[ds.prm] = 0;
  if (ds.pcare) { P.care = ds.pcare; if (P.pkg && ds.pcare === "none") P.care = pPkg(P.pkg).careId; }
  if (ds.ptog && P.sel[ds.ptog]) track("Add-on Added", { addon: ds.ptog });
  let picked = ds.pkg ? choosePackage(ds.pkg) : false;
  if (ds.pcalc) picked = P.pkg === ds.pcalc ? true : choosePackage(ds.pcalc, "calculator");
  renderPackages();
  renderAddons();
  renderCare();
  renderQuote();
  observeReveal();
  if (picked) setTimeout(() => scrollToEl("buildHead"), 250);
});

// Returns true when a package was picked (not un-picked).
function choosePackage(id, from) {
  P.pkg = P.pkg === id ? null : id;
  P.care = "none";
  if (!P.pkg) return false;
  track("Package Chosen", { package: id, market: P.mkt, from: from || "card" });
  const b = pPkg(id);
  P.plan = b.plan;
  // Single add-ons the package already covers come off the extras list.
  for (const k in b.items) if (!pAddon(k).qty) P.sel[k] = 0;
  toastP(pt("pkgLoaded"));
  return true;
}

function copyQuote() {
  const txt = quoteText();
  const done = () => toastP(pt("copied"));
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (e) {}
    ta.remove();
  };
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
}

// Phones: a bar with the running total that jumps to the quote, shown while the quote is off screen.
const quoteObs = new IntersectionObserver(([en]) => pricingEl.classList.toggle("quote-visible", en.isIntersecting), { root: pricingEl, threshold: 0.05 });

renderPricing();
