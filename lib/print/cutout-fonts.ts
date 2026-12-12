// Display fonts for the magazine cut-out letters (only loaded on that print page).
import {
  Abril_Fatface,
  Alfa_Slab_One,
  Anton,
  Archivo_Black,
  Bebas_Neue,
  Bungee,
  Courier_Prime,
  DM_Serif_Display,
  Permanent_Marker,
  Playfair_Display,
  Shrikhand,
  Special_Elite,
  Ultra,
} from "next/font/google";

const abril = Abril_Fatface({ variable: "--cf-abril", weight: "400", subsets: ["latin"], display: "block" });
const alfa = Alfa_Slab_One({ variable: "--cf-alfa", weight: "400", subsets: ["latin"], display: "block" });
const anton = Anton({ variable: "--cf-anton", weight: "400", subsets: ["latin"], display: "block" });
const archivo = Archivo_Black({ variable: "--cf-archivo", weight: "400", subsets: ["latin"], display: "block" });
const bebas = Bebas_Neue({ variable: "--cf-bebas", weight: "400", subsets: ["latin"], display: "block" });
const bungee = Bungee({ variable: "--cf-bungee", weight: "400", subsets: ["latin"], display: "block" });
const courier = Courier_Prime({ variable: "--cf-courier", weight: "700", subsets: ["latin"], display: "block" });
const dmserif = DM_Serif_Display({ variable: "--cf-dmserif", weight: "400", style: "italic", subsets: ["latin"], display: "block" });
const marker = Permanent_Marker({ variable: "--cf-marker", weight: "400", subsets: ["latin"], display: "block" });
const playfair = Playfair_Display({ variable: "--cf-playfair", weight: "900", style: ["normal", "italic"], subsets: ["latin"], display: "block" });
const shrikhand = Shrikhand({ variable: "--cf-shrikhand", weight: "400", subsets: ["latin"], display: "block" });
const elite = Special_Elite({ variable: "--cf-elite", weight: "400", subsets: ["latin"], display: "block" });
const ultra = Ultra({ variable: "--cf-ultra", weight: "400", subsets: ["latin"], display: "block" });

export const cutoutFontVars = [abril, alfa, anton, archivo, bebas, bungee, courier, dmserif, marker, playfair, shrikhand, elite, ultra]
  .map((f) => f.variable)
  .join(" ");
