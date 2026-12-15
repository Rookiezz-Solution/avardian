// ONE_PAGE=1 builds a single-page site: only the home page, with the menu
// pointing at its sections. Used by the GitHub Pages deploy.
export default { onePage: process.env.ONE_PAGE === "1" };
