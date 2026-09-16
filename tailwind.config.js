/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./*.html", "./src/**/*.{html,js}"],
  theme: {
    extend: {
      fontFamily: {
        caveat: ['Caveat', 'cursive'],
        apple: ['Homemade Apple', 'cursive'],
        shadows: ['Shadows Into Light', 'cursive'],
      },
    },
  },
  plugins: [],
}

