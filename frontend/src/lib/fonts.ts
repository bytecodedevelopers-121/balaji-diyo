import { Inter, Tiro_Devanagari_Hindi } from "next/font/google";

/**
 * The design template sets every Latin family in Inter, with Tiro Devanagari Hindi for Hindi text.
 * The three exports keep their old names and CSS variables so existing `font-raleway` /
 * `font-poppins` / `font-playfair-display` classes keep working.
 */
export const raleway = Inter({ subsets: ["latin"], variable: "--font-raleway", display: "swap" });

export const poppins = Inter({ subsets: ["latin"], variable: "--font-poppins", display: "swap", preload: false });

export const playfairDisplay = Inter({ subsets: ["latin"], variable: "--font-playfair-display", display: "swap", preload: false });

export const devanagari = Tiro_Devanagari_Hindi({ subsets: ["devanagari"], weight: "400", variable: "--font-deva", display: "swap", preload: false });
