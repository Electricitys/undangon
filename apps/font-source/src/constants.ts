import packageJson from "../package.json" with { type: "json" };

const CONSTANTS = { VERSION: packageJson.version };

export default CONSTANTS;
