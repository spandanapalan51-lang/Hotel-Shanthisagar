
require("dotenv").config({ path: __dirname + "/.env" });

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const { Server } = require("socket.io");

const Order = require("./models/order");
const Food = require("./models/food");

const app = express();

app.use(cors());
app.use(express.json());

let databaseStatus = "Not connected";
let razorpay = null;

// ==========================================
// RAZORPAY CONFIGURATION
// ==========================================

if (
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET &&
    process.env.RAZORPAY_KEY_ID.startsWith("rzp_test_") &&
    process.env.RAZORPAY_KEY_SECRET !== "REPLACE_LATER"
) {
    razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });
}

// ==========================================
// CREATE RAZORPAY TEST ORDER
// ==========================================

app.post("/api/payment/create-order", async (req, res) => {
    try {
        if (!razorpay) {
            return res.status(503).json({
                success: false,
                message: "Test payment credentials are not configured."
            });
        }

        const amount = Number(req.body.amount);

        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid payment amount."
            });
        }

        const order = await razorpay.orders.create({
            amount: Math.round(amount * 100),
            currency: "INR",
            receipt: "cafe_" + Date.now()
        });

        res.json({
            success: true,
            order
        });

    } catch (error) {
        console.error("Payment order error:", error);

        res.status(500).json({
            success: false,
            message: "Could not create payment order."
        });
    }
});

// ==========================================
// VERIFY RAZORPAY PAYMENT SIGNATURE
// ==========================================

app.post("/api/payment/verify", (req, res) => {
    try {
        if (!razorpay) {
            return res.status(503).json({
                success: false,
                message: "Payment gateway is not configured."
            });
        }

        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (
            !razorpay_order_id ||
            !razorpay_payment_id ||
            !razorpay_signature
        ) {
            return res.status(400).json({
                success: false,
                message: "Missing payment details."
            });
        }

        const generatedSignature = crypto
            .createHmac(
                "sha256",
                process.env.RAZORPAY_KEY_SECRET
            )
            .update(
                razorpay_order_id + "|" + razorpay_payment_id
            )
            .digest("hex");

        const signaturesMatch =
            /^[a-f0-9]{64}$/i.test(razorpay_signature) &&
            crypto.timingSafeEqual(
                Buffer.from(generatedSignature, "hex"),
                Buffer.from(razorpay_signature, "hex")
            );

        if (!signaturesMatch) {
            return res.status(400).json({
                success: false,
                message: "Payment verification failed."
            });
        }

        res.json({
            success: true,
            message: "Payment signature verified."
        });

    } catch (error) {
        console.error("Payment verification error:", error);

        res.status(500).json({
            success: false,
            message: "Could not verify payment."
        });
    }
});

// ==========================================
// CREATE SERVER AND SOCKET.IO
// ==========================================

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// ==========================================
// CAFEFLOW - ORDER API
// ==========================================

// Save a new customer order

app.post("/api/orders", async (req, res) => {
    try {
        const {
            customerName,
            tableNumber,
            items,
            total,
            tip
        } = req.body;

        // Validate table number
        if (
            !Number.isInteger(tableNumber) ||
            tableNumber < 1
        ) {
            return res.status(400).json({
                message: "Please provide a valid table number."
            });
        }

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                message: "Please add at least one food item."
            });
        }

        if (
            !Number.isFinite(total) ||
            total < 0 ||
            !Number.isFinite(tip ?? 0) ||
            (tip ?? 0) < 0
        ) {
            return res.status(400).json({
                message: "Invalid order amount."
            });
        }

        const validItems = items.every(item =>
            typeof item.name === "string" &&
            item.name.trim() !== "" &&
            Number.isFinite(item.price) &&
            item.price >= 0 &&
            Number.isInteger(item.quantity) &&
            item.quantity > 0
        );

        if (!validItems) {
            return res.status(400).json({
                message: "Invalid food item details."
            });
        }

        const calculatedTotal = items.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0
        ) + (tip ?? 0);

        if (Math.abs(calculatedTotal - total) > 0.01) {
            return res.status(400).json({
                message: "Order total does not match item prices."
            });
        }

        const newOrder = await Order.create({
            customerName: customerName || "Guest",
            tableNumber: tableNumber,
            items,
            total,
            tip: tip ?? 0,
            status: "Preparing",
            paymentStatus: "Pending"
        });

        io.emit("new-order", newOrder);

        res.status(201).json({
            message: "Order saved successfully!",
            order: newOrder
        });

    } catch (error) {
        console.error("Order creation error:", error);

        res.status(500).json({
            message: "Could not save order."
        });
    }
});

// Get all orders

app.get("/api/orders", async (req, res) => {
    try {
        const orders = await Order.find().sort({ createdAt: -1 });
        res.json(orders);

    } catch (error) {
        res.status(500).json({
            message: "Could not fetch orders."
        });
    }
});

// Update order status

app.patch("/api/orders/:id/status", async (req, res) => {
    try {
        const allowedStatuses = [
            "Preparing",
            "Ready",
            "Served",
            "Cancelled"
        ];

        const { status } = req.body;

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid order status."
            });
        }

        const updatedOrder = await Order.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true, runValidators: true }
        );

        if (!updatedOrder) {
            return res.status(404).json({
                message: "Order not found."
            });
        }

        io.emit("order-status-updated", updatedOrder);

        res.json({
            message: "Order status updated!",
            order: updatedOrder
        });

    } catch (error) {
        res.status(500).json({
            message: "Could not update order status."
        });
    }
});

// ==========================================
// GENERAL API
// ==========================================

app.get("/", (req, res) => {
    res.send("Hotel Shanthisagar CaféFlow Backend is Running!");
});

app.get("/api/health", (req, res) => {
    res.json({
        server: "Running",
        database: databaseStatus
    });
});

// ==========================================
// SOCKET.IO CONNECTION
// ==========================================

io.on("connection", (socket) => {
    console.log("A user connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("A user disconnected:", socket.id);
    });
});

// ==========================================
// MONGODB CONNECTION
// ==========================================

if (process.env.MONGODB_URI) {
    mongoose.connect(process.env.MONGODB_URI)
        .then(() => {
            databaseStatus = "Connected";
            console.log("MongoDB connected successfully!");
        })
        .catch((error) => {
            databaseStatus = "Connection failed";
            console.error("MongoDB connection error:", error.message);
        });
} else {
    console.log("MongoDB URL not configured yet.");
}

// ==========================================
// FOOD API ROUTES
// ==========================================

// Add food

app.post("/api/foods", async (req, res) => {
    try {
        const {
            name,
            category,
            price,
            description,
            image,
            available
        } = req.body;

        if (!name || !category || price === undefined || price === null) {
            return res.status(400).json({
                message: "Name, category and price are required."
            });
        }

        const food = await Food.create({
            name,
            category,
            price,
            description,
            image,
            available
        });

        res.status(201).json({
            message: "Food item added successfully",
            food
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// Get food

app.get("/api/foods", async (req, res) => {
    try {
        const foods = await Food.find().sort({
            category: 1,
            name: 1
        });

        res.json(foods);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// Update food

app.patch("/api/foods/:id", async (req, res) => {
    try {
        const allowedFields = [
            "name",
            "category",
            "price",
            "description",
            "image",
            "available"
        ];

        const updates = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        const food = await Food.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        );

        if (!food) {
            return res.status(404).json({
                message: "Food item not found."
            });
        }

        res.json({
            message: "Food item updated successfully",
            food
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// Delete food

app.delete("/api/foods/:id", async (req, res) => {
    try {
        const food = await Food.findByIdAndDelete(req.params.id);

        if (!food) {
            return res.status(404).json({
                message: "Food item not found."
            });
        }

        res.json({
            message: "Food item deleted successfully"
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(
        `CaféFlow backend running at http://localhost:${PORT}`
    );
});
