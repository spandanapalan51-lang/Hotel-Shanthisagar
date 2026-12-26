
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
    {
        customerName: {
            type: String,
            default: "Guest",
            trim: true
        },

        // ADDED: TABLE NUMBER
        tableNumber: {
            type: Number,
            required: true,
            min: 1
        },

        items: [
            {
                name: {
                    type: String,
                    required: true,
                    trim: true
                },
                price: {
                    type: Number,
                    required: true,
                    min: 0
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                }
            }
        ],

        total: {
            type: Number,
            required: true,
            min: 0
        },

        tip: {
            type: Number,
            default: 0,
            min: 0
        },

        status: {
            type: String,
            enum: ["Preparing", "Ready", "Served", "Cancelled"],
            default: "Preparing"
        },

        paymentStatus: {
            type: String,
            enum: ["Pending", "Paid", "Demo Paid", "Failed", "Refunded"],
            default: "Pending"
        },

        paymentMethod: {
            type: String,
            enum: ["Cash", "Card", "UPI", "Not selected"],
            default: "Not selected"
        },

        paymentId: {
            type: String,
            default: null
        },

        paymentReference: {
            type: String,
            default: null
        },

        upiApp: {
            type: String,
            enum: ["Google Pay", "PhonePe", "Paytm", ""],
            default: ""
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Order", orderSchema);
