export interface SeedCategory {
  name: string;
  group: string;
  isActive: boolean;
}

/**
 * 52 business categories grouped by industry.
 * Only the 3 MVP pilot categories have isActive: true.
 */
export const BUSINESS_CATEGORIES: readonly SeedCategory[] = [
  // Health (Pilot: Dental clinics)
  { name: "Dental clinics", group: "Health", isActive: true },
  { name: "Hospitals", group: "Health", isActive: false },
  { name: "Diagnostic centers", group: "Health", isActive: false },
  { name: "Eye clinics", group: "Health", isActive: false },
  { name: "Physiotherapy clinics", group: "Health", isActive: false },
  { name: "Pharmacies", group: "Health", isActive: false },
  { name: "Ayurvedic clinics", group: "Health", isActive: false },
  { name: "Veterinary clinics", group: "Health", isActive: false },

  // Real Estate (Pilot: Real estate agents)
  { name: "Real estate agents", group: "Real Estate", isActive: true },
  { name: "Property developers", group: "Real Estate", isActive: false },
  { name: "Construction companies", group: "Real Estate", isActive: false },
  { name: "Interior designers", group: "Real Estate", isActive: false },
  { name: "Architects", group: "Real Estate", isActive: false },

  // Digital Marketing & IT (Pilot: Digital marketing agencies)
  { name: "Digital marketing agencies", group: "Digital Marketing", isActive: true },
  { name: "Web design companies", group: "Digital Marketing", isActive: false },
  { name: "Software companies", group: "Digital Marketing", isActive: false },
  { name: "IT support services", group: "Digital Marketing", isActive: false },
  { name: "Printing and branding agencies", group: "Digital Marketing", isActive: false },

  // Education
  { name: "Schools", group: "Education", isActive: false },
  { name: "Colleges", group: "Education", isActive: false },
  { name: "Coaching centers", group: "Education", isActive: false },
  { name: "Preschools and daycares", group: "Education", isActive: false },
  { name: "Computer training institutes", group: "Education", isActive: false },
  { name: "Driving schools", group: "Education", isActive: false },

  // Food & Hospitality
  { name: "Restaurants", group: "Food", isActive: false },
  { name: "Cafes and bakeries", group: "Food", isActive: false },
  { name: "Catering services", group: "Food", isActive: false },
  { name: "Hotels and resorts", group: "Food", isActive: false },
  { name: "Sweet shops", group: "Food", isActive: false },

  // Automotive
  { name: "Car dealerships", group: "Automotive", isActive: false },
  { name: "Car repair and service centers", group: "Automotive", isActive: false },
  { name: "Two wheeler dealers", group: "Automotive", isActive: false },
  { name: "Auto spare parts stores", group: "Automotive", isActive: false },

  // Beauty & Wellness
  { name: "Beauty salons", group: "Beauty & Wellness", isActive: false },
  { name: "Gyms and fitness centers", group: "Beauty & Wellness", isActive: false },
  { name: "Yoga studios", group: "Beauty & Wellness", isActive: false },
  { name: "Spa and wellness centers", group: "Beauty & Wellness", isActive: false },

  // Retail
  { name: "Jewellery stores", group: "Retail", isActive: false },
  { name: "Textile and clothing stores", group: "Retail", isActive: false },
  { name: "Furniture stores", group: "Retail", isActive: false },
  { name: "Electronics stores", group: "Retail", isActive: false },
  { name: "Optical stores", group: "Retail", isActive: false },
  { name: "Hardware and building materials", group: "Retail", isActive: false },

  // Home & Professional Services
  { name: "Chartered accountants", group: "Professional Services", isActive: false },
  { name: "Law firms", group: "Professional Services", isActive: false },
  { name: "Travel agencies", group: "Travel", isActive: false },
  { name: "Event management companies", group: "Events", isActive: false },
  { name: "Photography studios", group: "Events", isActive: false },
  { name: "Packers and movers", group: "Home Services", isActive: false },
  { name: "Pest control services", group: "Home Services", isActive: false },
  { name: "Solar panel installers", group: "Home Services", isActive: false },
  { name: "Security guard agencies", group: "Business Services", isActive: false },
];
