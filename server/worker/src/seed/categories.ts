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
  { name: "Hospitals", group: "Health", isActive: true },
  { name: "Diagnostic centers", group: "Health", isActive: true },
  { name: "Eye clinics", group: "Health", isActive: true },
  { name: "Physiotherapy clinics", group: "Health", isActive: true },
  { name: "Pharmacies", group: "Health", isActive: true },
  { name: "Ayurvedic clinics", group: "Health", isActive: true },
  { name: "Veterinary clinics", group: "Health", isActive: true },

  // Real Estate (Pilot: Real estate agents)
  { name: "Real estate agents", group: "Real Estate", isActive: true },
  { name: "Property developers", group: "Real Estate", isActive: true },
  { name: "Construction companies", group: "Real Estate", isActive: true },
  { name: "Interior designers", group: "Real Estate", isActive: true },
  { name: "Architects", group: "Real Estate", isActive: true },

  // Digital Marketing & IT (Pilot: Digital marketing agencies)
  { name: "Digital marketing agencies", group: "Digital Marketing", isActive: true },
  { name: "Web design companies", group: "Digital Marketing", isActive: true },
  { name: "Software companies", group: "Digital Marketing", isActive: true },
  { name: "IT support services", group: "Digital Marketing", isActive: true },
  { name: "Printing and branding agencies", group: "Digital Marketing", isActive: true },

  // Education
  { name: "Schools", group: "Education", isActive: true },
  { name: "Colleges", group: "Education", isActive: true },
  { name: "Coaching centers", group: "Education", isActive: true },
  { name: "Preschools and daycares", group: "Education", isActive: true },
  { name: "Computer training institutes", group: "Education", isActive: true },
  { name: "Driving schools", group: "Education", isActive: true },

  // Food & Hospitality
  { name: "Restaurants", group: "Food", isActive: true },
  { name: "Cafes and bakeries", group: "Food", isActive: true },
  { name: "Catering services", group: "Food", isActive: true },
  { name: "Hotels and resorts", group: "Food", isActive: true },
  { name: "Sweet shops", group: "Food", isActive: true },

  // Automotive
  { name: "Car dealerships", group: "Automotive", isActive: true },
  { name: "Car repair and service centers", group: "Automotive", isActive: true },
  { name: "Two wheeler dealers", group: "Automotive", isActive: true },
  { name: "Auto spare parts stores", group: "Automotive", isActive: true },

  // Beauty & Wellness
  { name: "Beauty salons", group: "Beauty & Wellness", isActive: true },
  { name: "Gyms and fitness centers", group: "Beauty & Wellness", isActive: true },
  { name: "Yoga studios", group: "Beauty & Wellness", isActive: true },
  { name: "Spa and wellness centers", group: "Beauty & Wellness", isActive: true },

  // Retail
  { name: "Jewellery stores", group: "Retail", isActive: true },
  { name: "Textile and clothing stores", group: "Retail", isActive: true },
  { name: "Furniture stores", group: "Retail", isActive: true },
  { name: "Electronics stores", group: "Retail", isActive: true },
  { name: "Optical stores", group: "Retail", isActive: true },
  { name: "Hardware and building materials", group: "Retail", isActive: true },

  // Home & Professional Services
  { name: "Chartered accountants", group: "Professional Services", isActive: true },
  { name: "Law firms", group: "Professional Services", isActive: true },
  { name: "Travel agencies", group: "Travel", isActive: true },
  { name: "Event management companies", group: "Events", isActive: true },
  { name: "Photography studios", group: "Events", isActive: true },
  { name: "Packers and movers", group: "Home Services", isActive: true },
  { name: "Pest control services", group: "Home Services", isActive: true },
  { name: "Solar panel installers", group: "Home Services", isActive: true },
  { name: "Security guard agencies", group: "Business Services", isActive: true },
];
