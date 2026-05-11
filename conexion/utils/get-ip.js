// conexion/utils/get-ip.js — Detecta las IPs locales del servidor
const os = require("os");

function getLocalIPs() {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === "IPv4" && !iface.internal) {
                ips.push({ name, address: iface.address });
            }
        }
    }
    return ips;
}

function getLocalIP() {
    const ips = getLocalIPs();
    return ips.length > 0 ? ips[0].address : "localhost";
}

module.exports = { getLocalIPs, getLocalIP };
