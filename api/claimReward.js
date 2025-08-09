import { ethers } from "ethers";

// Simpan cooldown di memory (reset kalau server restart).
// Untuk production mainnet, pakai database (Supabase, MongoDB, dll).
const lastPlayed = {};

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const { wallet, score } = req.body;

        // Validasi input
        if (!wallet || !ethers.isAddress(wallet)) {
            return res.status(400).json({ error: "Alamat wallet tidak valid" });
        }
        if (!score || score <= 0) {
            return res.status(400).json({ error: "Score tidak valid" });
        }

        // Cek cooldown 24 jam
        const now = Date.now();
        if (lastPlayed[wallet] && now - lastPlayed[wallet] < 24 * 60 * 60 * 1000) {
            const sisa = Math.ceil((24 * 60 * 60 * 1000 - (now - lastPlayed[wallet])) / (1000 * 60));
            return res.status(403).json({ error: `Cooldown aktif. Coba lagi ${sisa} menit lagi` });
        }

        // Hitung reward
        let reward = score * 0.1; // 0.1 MON per skor
        if (reward > 5) reward = 5; // Maksimal 5 MON

        // Koneksi ke Monad Testnet
        const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
        const signer = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

        // Kirim MON
        const tx = await signer.sendTransaction({
            to: wallet,
            value: ethers.parseEther(reward.toString())
        });

        await tx.wait();

        // Update cooldown
        lastPlayed[wallet] = now;

        return res.status(200).json({
            success: true,
            wallet,
            reward,
            txHash: tx.hash,
            message: `Berhasil mengirim ${reward} MON ke ${wallet}`
        });

    } catch (err) {
        console.error("Error claimReward:", err);
        return res.status(500).json({ error: "Gagal mengirim reward", details: err.message });
    }
}
