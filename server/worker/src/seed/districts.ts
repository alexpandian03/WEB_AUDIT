export interface SeedDistrict {
  name: string;
  state: string;
  subAreas: string[];
  isActive: boolean;
}

/**
 * All 38 districts of Tamil Nadu.
 * Only the MVP pilot district (Tiruchirappalli) has isActive: true.
 */
export const TAMIL_NADU_DISTRICTS: readonly SeedDistrict[] = [
  {
    name: "Tiruchirappalli",
    state: "Tamil Nadu",
    subAreas: [
      "Thillai Nagar",
      "Cantonment",
      "Srirangam",
      "Woraiyur",
      "K.K. Nagar",
      "Anna Nagar",
      "Tennur",
      "Golden Rock",
      "Thiruverumbur",
      "Puthur",
      "Ariyamangalam",
      "Edamalaipatti Pudur",
      "Lalgudi",
    ],
    isActive: true,
  },
  { name: "Ariyalur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Chengalpattu", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Chennai", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Coimbatore", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Cuddalore", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Dharmapuri", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Dindigul", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Erode", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Kallakurichi", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Kanchipuram", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Kanyakumari", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Karur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Krishnagiri", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Madurai", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Mayiladuthurai", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Nagapattinam", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Namakkal", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Nilgiris", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Perambalur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Pudukkottai", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Ramanathapuram", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Ranipet", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Salem", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Sivaganga", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tenkasi", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Thanjavur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Theni", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Thoothukudi", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tirunelveli", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tirupathur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tiruppur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tiruvallur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tiruvannamalai", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Tiruvarur", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Vellore", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Viluppuram", state: "Tamil Nadu", subAreas: [], isActive: false },
  { name: "Virudhunagar", state: "Tamil Nadu", subAreas: [], isActive: false },
];
