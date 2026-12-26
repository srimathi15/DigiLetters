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
        paper: "#F8DEBF",   // the page itself (assets/ui/print/paper-grain.webp)
        leaf: "#FEF1DE",    // a lighter sheet lying on the page
        rouge: "#861419",   // the one printing ink: titles, lines, buttons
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
        haviland: ["'Mr De Haviland'", "cursive"],
        beth: ["'Beth Ellen'", "cursive"],
        nothing: ["'Nothing You Could Do'", "cursive"],
        reenie: ["'Reenie Beanie'", "cursive"],
        squarepeg: ["'Square Peg'", "cursive"],
        typed: ["'Special Elite'", "'Courier New'", "monospace"],
      },
      boxShadow: {
        paper: "0 0 0 1px rgba(120,60,25,.10), 0 2px 4px rgba(90,45,20,.28), 0 10px 26px rgba(90,45,20,.22)",
      },
    },
  },
  plugins: [],
};
