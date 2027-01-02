/**
 * Offline GSTIN checks (no network): shape, state code and check digit.
 * Safe to use in the browser and on the server. The online lookup against the
 * GST portal (via a GSP) lives in gstVerify.ts.
 *
 * GSTIN layout (15 chars): 2-digit state code · 10-char PAN · entity number ·
 * 1 char (usually "Z") · check character.
 */

export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (old)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
  "99": "Centre Jurisdiction",
};

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const SHAPE = /^[0-9]{2}[A-Z0-9]{10}[1-9A-Z][A-Z0-9][A-Z0-9]$/;

/** Uppercase and drop spaces/dashes people type in. */
export function normalizeGstin(raw: string) {
  return raw.toUpperCase().replace(/[\s-]/g, "");
}

/** The check character for the first 14 characters of a GSTIN. */
export function gstinCheckChar(first14: string) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export type GstinCheck =
  | { valid: true; gstin: string; stateCode: string; stateName: string }
  | { valid: false; gstin: string; error: string };

export function checkGstin(raw: string): GstinCheck {
  const gstin = normalizeGstin(raw);
  if (gstin.length !== 15) return { valid: false, gstin, error: "A GSTIN has 15 characters." };
  if (!SHAPE.test(gstin)) return { valid: false, gstin, error: "This doesn't look like a GSTIN (e.g. 09ABCDE1234F1Z5)." };
  const stateCode = gstin.slice(0, 2);
  const stateName = GST_STATES[stateCode];
  if (!stateName) return { valid: false, gstin, error: `"${stateCode}" is not a valid GST state code.` };
  if (gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) return { valid: false, gstin, error: "The GSTIN's last character doesn't match. Please check for a typo." };
  return { valid: true, gstin, stateCode, stateName };
}
