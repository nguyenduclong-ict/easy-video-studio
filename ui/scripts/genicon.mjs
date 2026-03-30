import { execSync } from "child_process";
import { copyFileSync, rmSync } from "fs";
import svg2img from "svg2img";
import path from "path";
import fs from "fs";

async function run() {
  //3. Convert from a local file
  await new Promise((resolve, reject) => {
    svg2img(
      path.resolve(import.meta.dirname, "../public/logo.svg"),
      {
        quality: 100,
        resvg: {
          dpi: 1000,
          fitTo: {
            mode: "width", // or height
            value: 1024,
          },
        },
      },
      function (error, buffer) {
        if (error) {
          reject(error);
          return;
        }
        fs.writeFileSync(
          path.resolve(import.meta.dirname, "../public/logo.png"),
          buffer,
        );
        resolve();
      },
    );
  });

  execSync("electron-icon-maker --input=./public/logo.png --output=./public", {
    stdio: "inherit",
  });

  copyFileSync("./public/icons/win/icon.ico", "./public/icon.ico");
  copyFileSync("./public/icons/mac/icon.icns", "./public/icon.icns");

  copyFileSync("./public/icons/win/icon.ico", "../src/resources/icon.ico");
  copyFileSync("./public/icons/mac/icon.icns", "../src/resources/icon.icns");

  rmSync("./public/icons", { recursive: true });
}

run();
