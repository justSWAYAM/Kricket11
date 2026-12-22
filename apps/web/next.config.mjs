import {fileURLToPath} from "node:url";

export default {
  async rewrites(){
    return [{source:"/grid-live",destination:`${process.env.API_ORIGIN||"http://127.0.0.1:4011"}/grid-live`}];
  },
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  poweredByHeader: false
};
