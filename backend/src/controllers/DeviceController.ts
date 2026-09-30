import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { generateKeyPair } from '../jobs/SignatureHandler.js';

/**
 * getDevices Controller
 *
 * Mengambil daftar seluruh data device dari database,
 * diurutkan berdasarkan ID secara ascending.
 */
export const getDevices = async (req: Request, res: Response) => {
    try {
        const devices = await prisma.device.findMany({
            select: {
                id: true,
            },
            orderBy: { id: 'asc' },
        });

        res.json(devices);
    } catch (error) {
        console.error("Error fetching devices:", error);
        res.status(500).json({
            error: 'Gagal mengambil data device',
        });
    }
};

/**
 * createDevice Controller
 *
 * Menambahkan device baru ke dalam sistem.
 *
 * Frontend hanya mengirimkan ID device.
 * Backend kemudian membuat pasangan public key dan private key
 * secara otomatis.
 *
 * Public key disimpan di database.
 * Private key TIDAK disimpan di database dan hanya dikembalikan
 * satu kali melalui response.
 */
export const createDevice = async (req: Request, res: Response) => {
    try {
        const { id } = req.body;

        // Validasi parameter wajib payload
        if (
            typeof id !== 'string' ||
            !id.trim()
        ) {
            return res.status(400).json({
                error: 'ID device wajib diisi',
            });
        }

        const deviceId = id.trim();

        // Generate pasangan public key dan private key
        const { publicKey, privateKey } = generateKeyPair();

        // Simpan hanya public key ke database
        const newDevice = await prisma.device.create({
            data: {
                id: deviceId,
                publicKey,
            },
            select: {
                id: true,
            },
        });

        /**
         * Private key hanya dikembalikan pada saat device dibuat.
         *
         * Private key tidak pernah disimpan di database.
         * Jika frontend menutup popup tanpa menyimpan private key,
         * private key tersebut tidak dapat diambil kembali.
         */
        res.status(201).json({
            device: newDevice,
            privateKey,
        });
    } catch (error) {
        console.error("Error creating device:", error);

        res.status(500).json({
            error: 'Gagal menambahkan device',
        });
    }
};

/**
 * deleteDevice Controller
 *
 * Menghapus entitas data device tertentu secara permanen
 * berdasarkan ID yang diberikan pada parameter rute.
 */
export const deleteDevice = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        if (typeof id !== 'string' || !id) { 
            return res.status(400).json({ error: 'ID device wajib diisi', }); 
        }

        await prisma.device.delete({
            where: { id },
        });

        res.status(200).json({
            message: 'Device berhasil dihapus',
        });
    } catch (error) {
        console.error("Error deleting device:", error);
        res.status(500).json({
            error: 'Gagal menghapus device',
        });
    }
};