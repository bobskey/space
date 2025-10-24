#!/usr/bin/env node
import axios from "axios";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { Keypair } from "@solana/web3.js";
import fs from "fs";
import readlineSync from "readline-sync";

const API_BASE = "https://api.spaceagri.com";
const FILE_NAME = "spaceagri.txt";
const TASK_ITEM_KEY = "f0cde08c-cd24-4a90-b07a-e0d7a691cccd";
const TASK_KEY = "TASK";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const commonHeaders = {
  "Content-Type": "application/json",
  "Login-Method": "wallet",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  Origin: "https://www.spaceagri.com",
  Referer: "https://www.spaceagri.com/",
  Accept: "*/*",
};

async function requestNonce(address) {
  const res = await axios.post(`${API_BASE}/nonce`, { address }, { headers: commonHeaders });
  return res.data?.nonce ?? res.data?.data?.nonce ?? null;
}

async function loginWallet(address, signature, nonce, inviteCode = "") {
  const payload = { address, signature, chain: "solana", nonce };
  if (inviteCode) payload.inviteCode = inviteCode;
  const res = await axios.post(`${API_BASE}/login/wallet`, payload, { headers: commonHeaders });
  return res.data;
}

async function doTask(token) {
  const headers = { ...commonHeaders, Authorization: `space ${token}` };
  const payload = { taskItemKey: TASK_ITEM_KEY, taskKey: TASK_KEY };
  const res = await axios.post(`${API_BASE}/task/do`, payload, { headers });
  return res.data;
}

async function openBlindBox(token) {
  const headers = { ...commonHeaders, Authorization: `space ${token}` };
  const res = await axios.post(`${API_BASE}/blind-box`, {}, { headers });
  return res.data?.data;
}

async function plantSeed(token, seedID, rarity) {
  const headers = { ...commonHeaders, Authorization: `space ${token}` };
  const payload = { seedID, rerity: rarity };
  const res = await axios.post(`${API_BASE}/plant`, payload, { headers });
  return res.data;
}

(async () => {
  console.clear();
  console.log("=== 🌾 SPACEAGRI AUTO CONNECT + TASK + BLIND-BOX + PLANT ===\n");

  const jumlah = readlineSync.questionInt("Masukkan jumlah wallet yang ingin dibuat: ");
  const invite = readlineSync.question("Masukkan kode referral (kosong = none): ") || "";

  console.log(`\n[+] Membuat ${jumlah} wallet. Referral: ${invite || "-"}\n`);

  for (let i = 0; i < jumlah; i++) {
    console.log(`=== Akun ${i + 1}/${jumlah} ===`);
    const kp = Keypair.generate();
    const address = kp.publicKey.toBase58();
    const privBase58 = bs58.encode(kp.secretKey);

    console.log(`📬 Address : ${address}`);
    fs.appendFileSync(FILE_NAME, `${address}|${privBase58}\n`);

    try {
      // === 1. Request nonce
      const nonce = await requestNonce(address);
      console.log(`🔑 Nonce   : ${nonce}`);

      // === 2. Sign UTF-8 nonce
      const sig = nacl.sign.detached(Buffer.from(nonce, "utf8"), kp.secretKey);
      const sigHex = Buffer.from(sig).toString("hex");

      // === 3. Login wallet
      const login = await loginWallet(address, sigHex, nonce, invite);
      if (!login.success || !login.data?.token) {
        console.log("⚠️  Login gagal:", login.error?.message || "Unknown");
        continue;
      }

      const token = login.data.token;
      console.log("✅ Login sukses, token diterima.");

      // === 4. Do task
      console.log("🧩 Mengirim task...");
      const taskRes = await doTask(token);
      console.log("📦 Task:", taskRes.error?.message || JSON.stringify(taskRes));

      // === 5. Buka blind box
      console.log("🎁 Membuka blind box...");
      const blind = await openBlindBox(token);
      if (!blind?.id) {
        console.log("⚠️  Gagal buka blind box.");
        continue;
      }
      console.log(`🌱 Seed: ${blind.name} | Rarity ${blind.rarity} | Boost ${blind.boost}`);

      // === 6. Tanam seed
      console.log("🌿 Menanam seed...");
      const plant = await plantSeed(token, blind.id, blind.rarity);
      console.log("✅ Plant result:", plant.error?.message || JSON.stringify(plant));
    } catch (err) {
      console.log("❌ Error:", err.response?.data || err.message);
    }

    console.log("");
    await sleep(1000);
  }

  console.log(`\n🎉 Selesai! Semua address|privatekey tersimpan di ${FILE_NAME}`);
})();
