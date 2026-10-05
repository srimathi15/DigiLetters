/** @type {import('tailwindcss').Config} */
module.exports = {
  // Every HTML page and every JS file in the project root is scanned,
  // so classes added from JavaScript are compiled too.
  content: ["./*.html", "./*.js", "./src/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        parch: "#FDF6E8",   // parchment panels
        cream: "#F3E7D0",   // light text on the desk
        tan: "#C9A876",     // borders, small labels
        brass: "#A97B3F",   // accents
        walnut: "#6B4423",  // secondary buttons
        desk: "#2A1C12",    // page background behind the wood
        ink: "#2B1D14",     // letter ink and dark text
        oxblood: "#7A1F2B", // primary buttons, wax
        rose: "#C98A86",
        sage: "#7E8F5C",
      },
      fontFamily: {
        // interface
        display: ["'Cormorant Garamond'", "Georgia", "serif"],
        type: ["'Special Elite'", "'Courier New'", "monospace"],
        // letter fonts (users pick one)
        caveat: ["Caveat", "cursive"],
        apple: ["'Homemade Apple'", "cursive"],
        shadows: ["'Shadows Into Light'", "cursive"],
        kalam: ["Kalam", "cursive"],
        dancing: ["'Dancing Script'", "cursive"],
        cedarville: ["'Cedarville Cursive'", "cursive"],
        aurore: ["'La Belle Aurore'", "cursive"],
      },
      boxShadow: {
        paper: "0 2px 4px rgba(20,12,6,.35), 0 12px 28px rgba(20,12,6,.45)",
      },
    },
  },
  plugins: [],
};
