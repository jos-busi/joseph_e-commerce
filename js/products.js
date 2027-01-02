// =====================================================================
//  EDIT THIS FILE to match your business: store details, prices, products
// =====================================================================

const STORE = {
  name: "GMP SHOP",                // short name used in the header and footer
  fullName: "Grace Mercy and Peace Shop", // full name (for reference)
  currency: "KSh ",
  phone: "0768255754",             // shown on the site; the call link uses +254
  email: "josephmaniratabara1@gmail.com",
  address: "123 Your Street, Your City",   // TODO: replace with the shop's real address
  // WhatsApp number in international format, digits only (e.g. "15551234567").
  // Leave empty to hide the WhatsApp buttons.
  whatsapp: "254768255754",
  // Social media page links. Leave a link empty to hide its icon.
  social: {
    facebook: "",
    tiktok: "",
    instagram: "",
    youtube: "",
  },
  deliveryFee: 5,          // charged for delivery orders; pickup is free
  // Payment details shown after an order is placed. Fill these in.
  mpesaNumber: "",         // M-Pesa number or paybill/till, e.g. "123456"
  mpesaName: "",          // name registered on the M-Pesa account
  bankName: "",            // bank name
  bankAccount: "",         // account number
  bankAccountName: "",     // account holder name
};

// Pickup stations used when the site runs without the database. Keep in line with
// supabase/pickup-stations.sql, which holds the live versions.
const PICKUP_STATIONS_FALLBACK = [
  { id: "kalobeyei-1", name: "Kalobeyei Village 1", group: "Kalobeyei", fee: 0,   readyHours: 5,  homeDeliveryFee: 20,   active: true },
  { id: "kalobeyei-2", name: "Kalobeyei Village 2", group: "Kalobeyei", fee: 0,   readyHours: 5,  homeDeliveryFee: 20,   active: true },
  { id: "kalobeyei-3", name: "Kalobeyei Village 3", group: "Kalobeyei", fee: 0,   readyHours: 5,  homeDeliveryFee: 20,   active: true },
  { id: "kakuma-1",    name: "Kakuma 1",            group: "Kakuma",    fee: 150, readyHours: 12, homeDeliveryFee: null, active: true },
  { id: "kakuma-2",    name: "Kakuma 2",            group: "Kakuma",    fee: 100, readyHours: 12, homeDeliveryFee: null, active: true },
  { id: "kakuma-3",    name: "Kakuma 3",            group: "Kakuma",    fee: 100, readyHours: 12, homeDeliveryFee: null, active: true },
  { id: "kakuma-4",    name: "Kakuma 4",            group: "Kakuma",    fee: 100, readyHours: 12, homeDeliveryFee: null, active: true },
];

const CATEGORIES = [
  { id: "sportswear", name: "Sportswear", icon: "🏃" },
  { id: "tshirts",    name: "T-Shirts",   icon: "👕" },
  { id: "shirts",     name: "Shirts",     icon: "👔" },
  { id: "trousers",   name: "Trousers",   icon: "👖" },
  { id: "shoes",      name: "Shoes",      icon: "👟" },
  { id: "footballs",  name: "Footballs",  icon: "⚽" },
];

const APPAREL_SIZES = ["S", "M", "L", "XL", "XXL"];
const TROUSER_SIZES = ["28", "30", "32", "34", "36"];
const SHOE_SIZES    = ["38", "39", "40", "41", "42", "43", "44", "45"];

let PRODUCTS = [
  // Sportswear
  { id: "sw-1", name: "Training Dri-Fit Top", category: "sportswear", price: 25, sizes: APPAREL_SIZES, icon: "🏃", color: "#e8f7fd", badge: "Bestseller", desc: "Lightweight, moisture-wicking top for training and gym sessions." },
  { id: "sw-2", name: "Running Shorts", category: "sportswear", price: 18, sizes: APPAREL_SIZES, icon: "🩳", color: "#e8f7fd", desc: "Breathable shorts with an inner brief and zip pocket." },
  { id: "sw-3", name: "Track Jacket", category: "sportswear", price: 45, sizes: APPAREL_SIZES, icon: "🧥", color: "#e8f7fd", desc: "Full-zip warm-up jacket with side pockets." },
  { id: "sw-4", name: "Compression Leggings", category: "sportswear", price: 30, sizes: APPAREL_SIZES, icon: "🦵", color: "#e8f7fd", desc: "Supportive, four-way stretch leggings for training." },

  // T-Shirts
  { id: "ts-1", name: "Classic Cotton T-Shirt", category: "tshirts", price: 12, sizes: APPAREL_SIZES, icon: "👕", color: "#e8f7fd", badge: "New", desc: "Soft everyday cotton tee with a relaxed fit." },
  { id: "ts-2", name: "Performance Tee", category: "tshirts", price: 20, sizes: APPAREL_SIZES, icon: "👕", color: "#e8f7fd", desc: "Quick-dry fabric that keeps you cool during matches." },
  { id: "ts-3", name: "Graphic Sports Tee", category: "tshirts", price: 15, sizes: APPAREL_SIZES, icon: "👕", color: "#e8f7fd", desc: "Bold printed tee for fans and casual wear." },

  // Shirts
  { id: "sh-1", name: "Oxford Sports Shirt", category: "shirts", price: 35, sizes: APPAREL_SIZES, icon: "👔", color: "#e8f7fd", desc: "Smart-casual button-down with a breathable weave." },
  { id: "sh-2", name: "Short-Sleeve Polo", category: "shirts", price: 22, sizes: APPAREL_SIZES, icon: "🎾", color: "#e8f7fd", desc: "Classic polo with ribbed collar, great for training and leisure." },
  { id: "sh-3", name: "Long-Sleeve Training Shirt", category: "shirts", price: 28, sizes: APPAREL_SIZES, icon: "👔", color: "#e8f7fd", desc: "Warm, stretchy long sleeves for cooler training days." },

  // Trousers
  { id: "tr-1", name: "Slim Track Pants", category: "trousers", price: 32, sizes: TROUSER_SIZES, icon: "👖", color: "#e8f7fd", desc: "Tapered track pants with zip ankles." },
  { id: "tr-2", name: "Chino Joggers", category: "trousers", price: 28, sizes: TROUSER_SIZES, icon: "👖", color: "#e8f7fd", desc: "Comfortable joggers that work on and off the pitch." },
  { id: "tr-3", name: "Cargo Training Trousers", category: "trousers", price: 38, sizes: TROUSER_SIZES, icon: "👖", color: "#e8f7fd", desc: "Durable cargo trousers with multiple pockets." },

  // Shoes
  { id: "sb-1", name: "Firm-Ground Football Boots", category: "shoes", price: 79, sizes: SHOE_SIZES, icon: "👟", color: "#e8f7fd", badge: "Popular", desc: "Grippy studs and a soft upper for natural ball control." },
  { id: "sb-2", name: "Running Trainers", category: "shoes", price: 65, sizes: SHOE_SIZES, icon: "👟", color: "#e8f7fd", desc: "Cushioned running shoes for road and track." },
  { id: "sb-3", name: "Futsal Indoor Shoes", category: "shoes", price: 55, sizes: SHOE_SIZES, icon: "👟", color: "#e8f7fd", desc: "Non-marking soles for indoor courts." },
  { id: "sb-4", name: "Casual Sneakers", category: "shoes", price: 49, sizes: SHOE_SIZES, icon: "👟", color: "#e8f7fd", desc: "Everyday sneakers with a clean, versatile look." },

  // Footballs
  { id: "fb-1", name: "Match Ball (Size 5)", category: "footballs", price: 60, sizes: [], icon: "⚽", color: "#e8f7fd", badge: "Pro", desc: "Official-size match ball with a durable, water-resistant cover." },
  { id: "fb-2", name: "Training Ball (Size 5)", category: "footballs", price: 25, sizes: [], icon: "⚽", color: "#e8f7fd", desc: "Hard-wearing ball for daily practice on any surface." },
  { id: "fb-3", name: "Kids Ball (Size 3)", category: "footballs", price: 14, sizes: [], icon: "⚽", color: "#e8f7fd", desc: "Lightweight ball for young players." },
  { id: "fb-4", name: "Mini Ball (Size 1)", category: "footballs", price: 10, sizes: [], icon: "⚽", color: "#e8f7fd", desc: "Small keepy-uppy ball, perfect for gifts." },
];

// Football repair services. "price" is a starting price shown as "from".
const REPAIR_SERVICES = [
  { id: "rp-1", name: "Football puncture & valve repair", category: "Footballs", price: 5,  turnaround: "Same day",  icon: "⚽", desc: "Patching leaks and replacing valves so your ball holds air again." },
  { id: "rp-2", name: "Bladder replacement", category: "Footballs", price: 15, turnaround: "1–2 days", icon: "⚽", desc: "New inner bladder fitted to a ball with a worn or burst bladder." },
  { id: "rp-3", name: "Ball re-stitching & panel repair", category: "Footballs", price: 12, turnaround: "1–3 days", icon: "🧵", desc: "Restitching loose seams and replacing damaged panels." },
];
