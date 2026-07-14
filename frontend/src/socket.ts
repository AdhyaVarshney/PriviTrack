import { io } from "socket.io-client";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

export const socket = io(BASE, { autoConnect: true });
