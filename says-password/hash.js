// hash.js
import bcrypt from "bcryptjs";

const password = "revany22"; // ganti sama password admin yg kamu mau

const run = async () => {
  const hash = await bcrypt.hash(password, 10);
  console.log("HASH:", hash);
};

run();
