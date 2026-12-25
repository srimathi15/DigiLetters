/** @type {import('tailwindcss').Config} */
module.exports = {
  // Every HTML page and every JS file in the project root is scanned,
  // so classes added from JavaScript are compiled too.
  content: ["./*.html", "./*.js", "./src/**/*.{html,js}"],
  // hover looks only where there is a real mouse, so taps never leave a button pink
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        paper: "#F2EADC",   // the page itself (assets/ui/print/paper-grain.webp)
        leaf: "#FBF6EB",    // a lighter sheet lying on the page
        rouge: "#A5121D",   // the one printing ink: titles, lines, buttons
        parch: "#FDF6E8",   // light text on rouge
        cream: "#F3E7D0",
        tan: "#C9A876",
        brass: "#A97B3F",
        walnut: "#6B4423",
        ink: "#2B1D14",     // letter ink and body text
        oxblood: "#7A1F2B", // wax, handles on a selected sticker
        rose: "#C98A86",
        sage: "#7E8F5C",
      },
      fontFamily: {
        // interface
        script: ["'Pinyon Script'", "cursive"],
        display: ["'Libre Caslon Condensed'", "Georgia", "serif"],
        body: ["'Libre Caslon Text'", "Georgia", "serif"],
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
        paper: "0 1px 3px rgba(60,35,20,.35), 0 7px 20px rgba(60,35,20,.2)",
      },
    },
  },
  plugins: [],
};
