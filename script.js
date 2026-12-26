
// ==========================================
// HOTEL SHANTHISAGAR - CAFEFLOW DEMO
// CUSTOMER + KITCHEN + WAITER + MANAGER
// MONGODB + SOCKET.IO BACKEND
// WITH DEMO PAYMENT OPTIONS
// ==========================================

let selectedRole = "";
let orders = [];
let cart = {};
let selectedTip = 0;
let currentCustomerOrderId = null;
let foodAvailability = {};
let backendFoods = [];

let selectedPaymentMethod = "Cash";
let selectedUpiApp = "Google Pay";

// ==========================================
// CAFEFLOW BACKEND + LIVE CONNECTION
// ==========================================

const API_URL = "https://hotel-shanthisagar.onrender.com";
const cafeSocket = io(API_URL);

currentCustomerOrderId =
    localStorage.getItem("currentCustomerOrderId") || null;

// Convert MongoDB order format into dashboard format
function convertBackendOrder(order) {
    const itemObject = {};

    (order.items || []).forEach(function(item) {
        itemObject[item.name] = {
            price: item.price,
            quantity: item.quantity
        };
    });

    return {
        id: order._id,
        tableNumber: order.tableNumber || "",
        items: itemObject,
        total: order.total,
        tip: order.tip || 0,
        status: order.status,
        paymentMethod: order.paymentMethod || "Not specified",
        paymentStatus: order.paymentStatus || "Pending"
    };
}

// ==========================================
// LOAD FOOD ITEMS FROM MONGODB
// ==========================================

async function loadBackendFoods() {
    try {
        const response = await fetch(`${API_URL}/api/foods`);

        if (!response.ok) {
            throw new Error("Unable to load food items.");
        }

        backendFoods = await response.json();

        backendFoods.forEach(function(food) {
            foodAvailability[food.name] = food.available;

            document.querySelectorAll(
                "#customerMenuSection .order-button[data-food]"
            ).forEach(function(button) {
                if (button.dataset.food !== food.name) return;

                button.dataset.price = food.price;

                const card = button.closest(".food-card");
                const priceElement = card?.querySelector(".food-price");

                if (priceElement) {
                    priceElement.textContent = "₹" + food.price;
                }

                button.disabled = !food.available;
                button.textContent = food.available
                    ? "Add to Cart +"
                    : "Currently Unavailable";
            });
        });

        const container = document.getElementById("backendFoodMenu");

        if (container) {
            container.innerHTML = "";

            const newFoods = backendFoods.filter(function(food) {
                const existingButton = Array.from(
                    document.querySelectorAll(
                        "#generatedFoodMenu .order-button[data-food]"
                    )
                ).some(function(button) {
                    return button.dataset.food === food.name;
                });

                return !existingButton;
            });

            if (newFoods.length > 0) {
                const heading = document.createElement("h2");
                heading.textContent = "✨ More Foods Added by Manager";
                container.appendChild(heading);
            }

            newFoods.forEach(function(food) {
                const card = document.createElement("div");
                card.className = "food-card";

                const name = document.createElement("h3");
                name.textContent = food.name;

                const category = document.createElement("p");
                category.textContent = food.category;

                const description = document.createElement("p");
                description.textContent = food.description || "";

                const price = document.createElement("p");
                price.className = "food-price";
                price.textContent = "₹" + food.price;

                const button = document.createElement("button");
                button.type = "button";
                button.className = "order-button";
                button.dataset.food = food.name;
                button.dataset.price = food.price;
                button.disabled = !food.available;
                button.textContent = food.available
                    ? "Add to Cart +"
                    : "Currently Unavailable";

                card.appendChild(name);
                card.appendChild(category);
                card.appendChild(description);
                card.appendChild(price);
                card.appendChild(button);

                container.appendChild(card);
            });
        }

        console.log("Food items loaded:", backendFoods);

    } catch (error) {
        console.error("Food loading error:", error);
        alert("Unable to load food items from the backend.");
    }
}

// ==========================================
// ADD NEW FOOD ITEM TO MONGODB
// ==========================================

document.getElementById("addFoodButton").addEventListener("click", async function() {
    const name = document.getElementById("newFoodName").value.trim();
    const category = document.getElementById("newFoodCategory").value.trim();
    const price = Number(document.getElementById("newFoodPrice").value);
    const description = document.getElementById("newFoodDescription").value.trim();

    if (!name || !category || !Number.isFinite(price) || price <= 0) {
        alert("Please enter a valid food name, category and price.");
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/foods`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, category, price, description })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Unable to add food.");
        }

        alert("Food added successfully!");

        document.getElementById("newFoodName").value = "";
        document.getElementById("newFoodCategory").value = "";
        document.getElementById("newFoodPrice").value = "";
        document.getElementById("newFoodDescription").value = "";

        await loadBackendFoods();
        renderManagerFood();

    } catch (error) {
        console.error("Add food error:", error);
        alert(error.message);
    }
});

// ==========================================
// LOAD ORDERS FROM MONGODB
// ==========================================

async function loadBackendOrders() {
    try {
        const response = await fetch(`${API_URL}/api/orders`);

        if (!response.ok) {
            throw new Error("Unable to load orders.");
        }

        const data = await response.json();
        orders = data.map(convertBackendOrder);

        if (typeof renderKitchenOrders === "function") {
            renderKitchenOrders();
        }

        if (typeof renderWaiterOrders === "function") {
            renderWaiterOrders();
        }

        if (typeof updateManagerSummary === "function") {
            updateManagerSummary();
        }

    } catch (error) {
        console.error("Order loading error:", error);
    }
}

// ==========================================
// SOCKET.IO CONNECTION
// ==========================================

cafeSocket.on("connect", function() {
    console.log("CaféFlow connected to backend!");
    loadBackendOrders();
});

cafeSocket.on("new-order", function() {
    loadBackendOrders();
});

cafeSocket.on("order-status-updated", function(updatedOrder) {
    loadBackendOrders();

    const savedOrderId =
        localStorage.getItem("currentCustomerOrderId");

    if (savedOrderId && updatedOrder._id === savedOrderId) {
        const notification =
            document.getElementById("customerOrderNotification");

        if (notification) {
            notification.textContent =
                updatedOrder.status === "Ready"
                    ? "🎉 Your food is ready! Please collect your order."
                    : updatedOrder.status === "Served"
                    ? "✅ Your order has been served. Enjoy your meal!"
                    : "Your order status: " + updatedOrder.status;

            notification.classList.remove("hidden");

            notification.classList.toggle(
                "ready",
                updatedOrder.status === "Ready"
            );
        }
    }
});

// Detect original menu food items
document.querySelectorAll(
    "#customerMenuSection .order-button[data-food]"
).forEach(function(button) {
    const food = button.dataset.food;
    if (food) foodAvailability[food] = true;
});

// ==========================================
// COMMON PAGE ELEMENTS
// ==========================================

const staffDashboardSection =
    document.getElementById("staffDashboardSection");

const heroSection = document.querySelector(".hero");
const loginSection = document.getElementById("loginSection");
const customerMenuSection =
    document.getElementById("customerMenuSection");

const customerButton = document.getElementById("customerButton");
const customerBackButton =
    document.getElementById("customerBackButton");

const backButton = document.getElementById("backButton");
const loginTitle = document.getElementById("loginTitle");
const loginForm = document.getElementById("loginForm");

const menuView = document.getElementById("customerMenuView");
const cartView = document.getElementById("cartView");
const paymentView = document.getElementById("paymentView");
const confirmationView = document.getElementById("confirmationView");

// ==========================================
// CUSTOMER PAGE NAVIGATION
// ==========================================

function showCustomerPage(page) {
    menuView.classList.add("hidden");
    cartView.classList.add("hidden");
    paymentView.classList.add("hidden");
    confirmationView.classList.add("hidden");

    page.classList.remove("hidden");

    window.scrollTo({ top: 0, behavior: "smooth" });
}

customerButton.addEventListener("click", function() {
    heroSection.classList.add("hidden");
    loginSection.classList.add("hidden");
    staffDashboardSection.classList.add("hidden");

    customerMenuSection.classList.remove("hidden");
    showCustomerPage(menuView);
});

customerBackButton.addEventListener("click", function() {
    customerMenuSection.classList.add("hidden");
    heroSection.classList.remove("hidden");

    window.scrollTo({ top: 0, behavior: "smooth" });
});

// ==========================================
// STAFF ROLE SELECTION AND LOGIN
// ==========================================

const roleCards = document.querySelectorAll(".role-card");

roleCards.forEach(function(card) {
    card.addEventListener("click", function() {
        if (card.id === "customerButton") return;

        selectedRole = card.dataset.role;
        loginTitle.textContent = selectedRole + " Login";

        heroSection.classList.add("hidden");
        customerMenuSection.classList.add("hidden");
        staffDashboardSection.classList.add("hidden");

        loginSection.classList.remove("hidden");

        document.getElementById("username").value = "";
        document.getElementById("password").value = "";
    });
});

backButton.addEventListener("click", function() {
    loginSection.classList.add("hidden");
    heroSection.classList.remove("hidden");
});

loginForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const username = document.getElementById("username").value.trim().toLowerCase();
    const password = document.getElementById("password").value;

    const STAFF_PASSWORD = "Shanthisagar@987";
    const validUsernames = ["manager", "kitchen", "waiter"];

    if (!validUsernames.includes(username)) {
        alert("Invalid username!");
        return;
    }

    if (password !== STAFF_PASSWORD) {
        alert("Incorrect password!");
        return;
    }

    selectedRole = username;

    loginSection.classList.add("hidden");
    heroSection.classList.add("hidden");
    customerMenuSection.classList.add("hidden");

    staffDashboardSection.classList.remove("hidden");
    showStaffDashboard();

    loadBackendOrders();
});

// ==========================================
// SHARED FOOD AVAILABILITY
// ==========================================

function updateCustomerFoodAvailability(food, available) {
    document.querySelectorAll(
        "#customerMenuSection .order-button[data-food]"
    ).forEach(function(button) {
        if (button.dataset.food !== food) return;

        button.disabled = !available;
        button.textContent = available
            ? "Add to Cart +"
            : "Currently Unavailable";

        const card = button.closest(".food-card");

        if (card) {
            card.classList.toggle("food-unavailable", !available);

            let status = card.querySelector(".food-availability-status");

            if (!status) {
                status = document.createElement("p");
                status.className = "food-availability-status";
                card.appendChild(status);
            }

            status.textContent = available
                ? "Available"
                : "Currently Unavailable";
        }
    });

    if (!available && cart[food]) {
        delete cart[food];
        updateCart();
    }
}

// ==========================================
// CUSTOMER - ADD FOOD TO CART
// ==========================================

customerMenuSection.addEventListener("click", function(event) {
    const button = event.target.closest(".order-button[data-food]");
    if (!button) return;

    const food = button.dataset.food;
    const price = Number(button.dataset.price);

    if (!food || !Number.isFinite(price) || price < 1) {
        alert("Invalid food item or price.");
        return;
    }

    if (foodAvailability[food] === false || button.disabled) {
        alert(food + " is currently unavailable.");
        return;
    }

    if (!cart[food]) {
        cart[food] = {
            price: price,
            quantity: 0
        };
    }

    cart[food].price = price;
    cart[food].quantity++;

    updateCart();
    alert(food + " added to your cart!");
});

// ==========================================
// CUSTOMER - UPDATE CART
// ==========================================

function updateCart() {
    const cartItems = document.getElementById("cartItems");

    let foodTotal = 0;
    let cartCount = 0;

    cartItems.innerHTML = "";

    for (const food in cart) {
        const item = cart[food];
        const subtotal = item.price * item.quantity;

        foodTotal += subtotal;
        cartCount += item.quantity;

        const cartItem = document.createElement("div");
        cartItem.className = "cart-item";

        cartItem.innerHTML = `
            <div>
                <strong></strong>
                <p></p>
            </div>
            <div class="quantity-controls">
                <button type="button" data-action="decrease">−</button>
                <strong>${item.quantity}</strong>
                <button type="button" data-action="increase">+</button>
            </div>
        `;

        cartItem.querySelector("strong").textContent = food;
        cartItem.querySelector("p").textContent =
            `₹${item.price} × ${item.quantity} = ₹${subtotal}`;

        cartItem.querySelectorAll("button").forEach(function(button) {
            button.dataset.food = food;
        });

        cartItems.appendChild(cartItem);
    }

    if (cartCount === 0) {
        cartItems.innerHTML =
            "<p>Your cart is empty. Please add food items.</p>";
    }

    document.getElementById("cartCount").textContent = cartCount;
    document.getElementById("foodTotal").textContent = "₹" + foodTotal;

    updateBill();
}

// Cart quantity controls
document.getElementById("cartItems").addEventListener("click", function(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const food = button.dataset.food;
    if (!cart[food]) return;

    if (button.dataset.action === "increase") {
        cart[food].quantity++;
    } else if (button.dataset.action === "decrease") {
        cart[food].quantity--;

        if (cart[food].quantity <= 0) {
            delete cart[food];
        }
    }

    updateCart();
});

document.getElementById("openCartButton").addEventListener("click", function() {
    updateCart();
    showCustomerPage(cartView);
});

document.getElementById("backToMenuButton").addEventListener("click", function() {
    showCustomerPage(menuView);
});

// ==========================================
// CUSTOMER - TIPS
// ==========================================

document.querySelectorAll(".tip-button").forEach(function(button) {
    button.addEventListener("click", function() {
        selectedTip = Math.max(0, Number(button.dataset.tip) || 0);

        document.getElementById("customTip").value = selectedTip;

        document.querySelectorAll(".tip-button").forEach(function(btn) {
            btn.classList.remove("active");
        });

        button.classList.add("active");
        updateBill();
    });
});

document.getElementById("customTip").addEventListener("input", function() {
    selectedTip = Math.max(
        0,
        Math.min(500, Number(this.value) || 0)
    );

    document.querySelectorAll(".tip-button").forEach(function(btn) {
        btn.classList.remove("active");
    });

    updateBill();
});

// ==========================================
// CUSTOMER - BILL CALCULATION
// ==========================================

function getFoodTotal() {
    let total = 0;

    for (const food in cart) {
        total += cart[food].price * cart[food].quantity;
    }

    return total;
}

function updateBill() {
    const foodTotal = getFoodTotal();
    const grandTotal = foodTotal + selectedTip;

    document.getElementById("foodTotal").textContent = "₹" + foodTotal;
    document.getElementById("tipAmount").textContent = "₹" + selectedTip;
    document.getElementById("grandTotal").textContent = "₹" + grandTotal;
}

// ==========================================
// DEMO PAYMENT UI
// ==========================================

function createPaymentOptions() {
    if (document.getElementById("cafePaymentOptions")) return;

    const panel = document.createElement("section");
    panel.id = "cafePaymentOptions";
    panel.className = "cafe-payment-options";

    panel.innerHTML = `
        <h2>Choose Payment Method</h2>
        <p>Demo checkout only — no real payment will be made.</p>

        <div class="payment-method-buttons">
            <button type="button" data-payment-method="Cash">
                💵 Cash
            </button>

            <button type="button" data-payment-method="Card">
                💳 Card
            </button>

            <button type="button" data-payment-method="UPI">
                📱 UPI
            </button>
        </div>

        <div id="demoPaymentDetails"></div>
    `;

    const payButton = document.getElementById("payNowButton");

    if (payButton && payButton.parentElement) {
        payButton.parentElement.insertBefore(panel, payButton);
    } else {
        paymentView.appendChild(panel);
    }

    panel.addEventListener("click", function(event) {
        const methodButton = event.target.closest("[data-payment-method]");
        if (!methodButton) return;

        selectedPaymentMethod = methodButton.dataset.paymentMethod;

        panel.querySelectorAll("[data-payment-method]").forEach(function(button) {
            button.classList.toggle(
                "active",
                button.dataset.paymentMethod === selectedPaymentMethod
            );
        });

        renderDemoPaymentDetails();
    });

    selectedPaymentMethod = "Cash";

    panel.querySelector('[data-payment-method="Cash"]')
        .classList.add("active");

    renderDemoPaymentDetails();
}

function renderDemoPaymentDetails() {
    const details = document.getElementById("demoPaymentDetails");
    if (!details) return;

    if (selectedPaymentMethod === "Cash") {
        details.innerHTML = `
            <h3>💵 Cash Payment</h3>
            <p>Please pay at the hotel counter when collecting your order.</p>
            <p><strong>Payment status:</strong> Pending at counter</p>
        `;
    }

    if (selectedPaymentMethod === "Card") {
        details.innerHTML = `
            <h3>💳 Demo Card Payment</h3>
            <p>This is a simulated card checkout for your project.</p>
            <p>No card number, expiry date or security code is collected.</p>
            <label>
                <input type="checkbox" id="confirmDemoCard">
                Simulate successful demo card payment
            </label>
        `;
    }

    if (selectedPaymentMethod === "UPI") {
        details.innerHTML = `
            <h3>📱 Demo UPI Payment</h3>
            <p>Select a sample UPI app for the demonstration.</p>

            <label for="demoUpiApp">UPI App</label>
            <select id="demoUpiApp">
                <option value="Google Pay">Google Pay</option>
                <option value="PhonePe">PhonePe</option>
                <option value="Paytm">Paytm</option>
            </select>

            <p>No UPI ID, PIN or banking details are required.</p>

            <label>
                <input type="checkbox" id="confirmDemoUpi">
                Simulate successful demo UPI payment
            </label>
        `;

        const upiSelect = document.getElementById("demoUpiApp");
        upiSelect.value = selectedUpiApp;

        upiSelect.addEventListener("change", function() {
            selectedUpiApp = this.value;
        });
    }
}

function validateDemoPayment() {
    if (selectedPaymentMethod === "Cash") {
        return true;
    }

    if (selectedPaymentMethod === "Card") {
        const checkbox = document.getElementById("confirmDemoCard");

        if (!checkbox || !checkbox.checked) {
            alert("Please confirm the demo card payment.");
            return false;
        }

        return true;
    }

    if (selectedPaymentMethod === "UPI") {
        const checkbox = document.getElementById("confirmDemoUpi");

        if (!checkbox || !checkbox.checked) {
            alert("Please confirm the demo UPI payment.");
            return false;
        }

        return true;
    }

    alert("Please select a payment method.");
    return false;
}

function getDemoPaymentStatus() {
    return selectedPaymentMethod === "Cash"
        ? "Pending"
        : "Demo Paid";
}

function getDemoPaymentReference() {
    if (selectedPaymentMethod === "Cash") {
        return "Pay at counter";
    }

    return "DEMO-" + selectedPaymentMethod.toUpperCase() + "-" +
        Date.now();
}

// ==========================================
// CUSTOMER - PAYMENT PAGE
// ==========================================

document.getElementById("continuePaymentButton").addEventListener("click", function() {
    const foodTotal = getFoodTotal();

    if (foodTotal === 0) {
        alert("Please add at least one food item.");
        return;
    }

    const grandTotal = foodTotal + selectedTip;

    document.getElementById("paymentFoodTotal").textContent = "₹" + foodTotal;
    document.getElementById("paymentTip").textContent = "₹" + selectedTip;
    document.getElementById("paymentGrandTotal").textContent = "₹" + grandTotal;

    createPaymentOptions();
    showCustomerPage(paymentView);
});

document.getElementById("backToCartButton").addEventListener("click", function() {
    showCustomerPage(cartView);
});

// ==========================================
// CUSTOMER - FEEDBACK FOOD ITEMS
// ==========================================

function loadFeedbackFoodItems() {
    const foodSelect = document.getElementById("feedbackFood");

    foodSelect.innerHTML =
        '<option value="">Select food item</option>';

    const order = orders.find(function(item) {
        return item.id === currentCustomerOrderId;
    });

    if (!order) return;

    for (const food in order.items) {
        const option = document.createElement("option");
        option.value = food;
        option.textContent = food;
        foodSelect.appendChild(option);
    }
}

// ==========================================
// CUSTOMER - SAVE ORDER TO MONGODB
// ==========================================

document.getElementById("payNowButton").addEventListener(
    "click",
    async function() {

        const foodTotal = getFoodTotal();

        if (foodTotal === 0) {
            alert("Your cart is empty.");
            showCustomerPage(menuView);
            return;
        }

        // TABLE NUMBER VALIDATION
        const tableNumberInput = document.getElementById("tableNumber");

        if (!tableNumberInput) {
            alert("Table number input was not found.");
            return;
        }

        const tableNumber = Number(tableNumberInput.value);

        if (
            !tableNumberInput.value.trim() ||
            !Number.isInteger(tableNumber) ||
            tableNumber < 1
        ) {
            alert("Please enter a valid table number.");
            tableNumberInput.focus();
            return;
        }

        if (!validateDemoPayment()) {
            return;
        }

        const grandTotal = foodTotal + selectedTip;

        const items = Object.entries(cart).map(function(entry) {
            return {
                name: entry[0],
                price: entry[1].price,
                quantity: entry[1].quantity
            };
        });

        const paymentStatus = getDemoPaymentStatus();
        const paymentReference = getDemoPaymentReference();

        const payButton = document.getElementById("payNowButton");
        payButton.disabled = true;

        try {
            const response = await fetch(`${API_URL}/api/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    customerName: "Guest",
                    tableNumber: tableNumber,
                    items: items,
                    total: grandTotal,
                    tip: selectedTip,
                    paymentMethod: selectedPaymentMethod,
                    paymentStatus: paymentStatus,
                    paymentReference: paymentReference,
                    upiApp: selectedPaymentMethod === "UPI"
                        ? selectedUpiApp
                        : ""
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Order could not be saved."
                );
            }

            const savedOrder = result.order;

            currentCustomerOrderId = savedOrder._id;

            localStorage.setItem(
                "currentCustomerOrderId",
                savedOrder._id
            );

            const newOrder = convertBackendOrder({
                ...savedOrder,
                paymentMethod: savedOrder.paymentMethod || selectedPaymentMethod,
                paymentStatus: savedOrder.paymentStatus || paymentStatus
            });

            orders.unshift(newOrder);

            const notification =
                document.getElementById("customerOrderNotification");

            if (notification) {
                notification.textContent =
                    "🔔 Your food order has been sent to the kitchen!";

                notification.classList.remove("hidden", "ready");
            }

            document.getElementById("confirmedOrderNumber").textContent =
                savedOrder._id;

            document.getElementById("confirmedTotal").textContent =
                "₹" + grandTotal;

            let orderHTML = "";

            for (const food in cart) {
                const item = cart[food];
                const subtotal = item.price * item.quantity;

                orderHTML += `
                    <p>
                        <span>${food} × ${item.quantity}</span>
                        <strong>₹${subtotal}</strong>
                    </p>
                `;
            }

            orderHTML += `
                <hr>
                <p><strong>Table Number:</strong> ${tableNumber}</p>
                <p><strong>Payment Method:</strong> ${selectedPaymentMethod}</p>
                <p><strong>Payment Status:</strong> ${paymentStatus}</p>
                <p><strong>Payment Reference:</strong> ${paymentReference}</p>
            `;

            if (selectedPaymentMethod === "UPI") {
                orderHTML += `
                    <p><strong>UPI App:</strong> ${selectedUpiApp}</p>
                `;
            }

            document.getElementById("confirmedItems").innerHTML =
                orderHTML;

            loadFeedbackFoodItems();

            alert("Your demo order has been saved successfully!");

            showCustomerPage(confirmationView);
            updateManagerSummary();

        } catch (error) {
            console.error("Order saving error:", error);
            alert(
                "Unable to save your order. Please check the backend server."
            );

        } finally {
            payButton.disabled = false;
        }
    }
);

// ==========================================
// CUSTOMER - NEW ORDER
// ==========================================

document.getElementById("newOrderButton").addEventListener("click", function() {
    cart = {};
    selectedTip = 0;
    selectedPaymentMethod = "Cash";
    selectedUpiApp = "Google Pay";

    document.getElementById("customTip").value = 0;

    document.querySelectorAll(".tip-button").forEach(function(btn) {
        btn.classList.remove("active");
    });

    updateCart();
    showCustomerPage(menuView);
});

// ==========================================
// TODAY'S SPECIAL - SHARED UPDATE
// ==========================================

function updateTodaysSpecial(name, price) {
    const specialName = document.getElementById("customerSpecialName");

    const specialSection = document.querySelector(
        "#customerMenuSection .today-special"
    );

    if (!specialName || !specialSection) {
        alert("Today's Special section was not found in HTML.");
        return false;
    }

    specialName.textContent = name;

    const priceElement =
        specialSection.querySelector(".food-price") ||
        specialSection.querySelector("strong");

    if (priceElement) {
        priceElement.textContent = "₹" + price;
    }

    const specialButton =
        specialSection.querySelector(".order-button[data-food]");

    if (specialButton) {
        const oldName = specialButton.dataset.food;

        if (oldName !== name) {
            if (cart[oldName]) {
                delete cart[oldName];
                updateCart();
            }

            delete foodAvailability[oldName];
        }

        specialButton.dataset.food = name;
        specialButton.dataset.price = price;
        specialButton.disabled = false;
        specialButton.textContent = "Add to Cart +";

        foodAvailability[name] = true;
    }

    return true;
}

function saveTodaysSpecial(nameInput, priceInput, messageElement) {
    const name = nameInput.value.trim();
    const price = Number(priceInput.value);

    if (!name || !Number.isFinite(price) || price < 1) {
        alert("Enter a valid special name and price.");
        return;
    }

    if (!updateTodaysSpecial(name, price)) return;

    if (messageElement) {
        messageElement.textContent =
            "Today's Special updated successfully!";
    }

    alert("Today's Special updated!");
}

// ==========================================
// STAFF DASHBOARD NAVIGATION
// ==========================================

function showStaffDashboard() {
    const title = document.getElementById("staffDashboardTitle");
    const subtitle = document.getElementById("staffDashboardSubtitle");

    document.getElementById("kitchenDashboard").classList.add("hidden");
    document.getElementById("waiterDashboard").classList.add("hidden");
    document.getElementById("managerDashboard").classList.add("hidden");

    if (selectedRole.toLowerCase().includes("kitchen")) {
        title.textContent = "👨‍🍳 Kitchen Dashboard";
        subtitle.textContent =
            "Prepare orders and manage food availability.";

        document.getElementById("kitchenDashboard").classList.remove("hidden");

        renderKitchenFoodManagement();
        renderKitchenOrders();

    } else if (selectedRole.toLowerCase().includes("waiter")) {
        title.textContent = "🛎️ Waiter Dashboard";
        subtitle.textContent = "Serve orders that are ready.";

        document.getElementById("waiterDashboard").classList.remove("hidden");
        renderWaiterOrders();

    } else {
        title.textContent = "📊 Manager Dashboard";
        subtitle.textContent =
            "Manage food, prices and hotel orders.";

        document.getElementById("managerDashboard").classList.remove("hidden");

        loadBackendFoods().then(function() {
            renderManagerFood();
        });

        updateManagerSummary();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// KITCHEN FOOD MANAGEMENT
// ==========================================

function renderKitchenFoodManagement() {
    const kitchenDashboard = document.getElementById("kitchenDashboard");
    const kitchenOrders = document.getElementById("kitchenOrders");

    if (!kitchenDashboard || !kitchenOrders) return;

    let panel = document.getElementById("kitchenFoodManagement");

    if (!panel) {
        panel = document.createElement("section");
        panel.id = "kitchenFoodManagement";
        panel.className = "kitchen-food-management";

        kitchenDashboard.insertBefore(panel, kitchenOrders);
    }

    const foodButtons = document.querySelectorAll(
        "#customerMenuSection .order-button[data-food]"
    );

    const uniqueFoods = new Map();

    foodButtons.forEach(function(button) {
        const food = button.dataset.food;
        if (!food) return;

        if (foodAvailability[food] === undefined) {
            foodAvailability[food] = true;
        }

        if (!uniqueFoods.has(food)) {
            uniqueFoods.set(food, Number(button.dataset.price) || 0);
        }
    });

    const foodRows = Array.from(uniqueFoods.entries()).map(function(entry) {
        const food = entry[0];
        const price = entry[1];
        const available = foodAvailability[food] !== false;

        return `
            <div class="kitchen-food-row"
                 data-kitchen-food="${encodeURIComponent(food)}">

                <strong class="kitchen-food-name"></strong>

                <span>₹${price}</span>

                <label>
                    <input type="checkbox"
                           data-kitchen-availability
                           ${available ? "checked" : ""}>
                    Available
                </label>

                <button type="button" data-kitchen-save-food>
                    Update Status
                </button>
            </div>
        `;
    }).join("");

    panel.innerHTML = `
        <h2>🍽️ Food Availability Management</h2>
        <p>Update which food items customers can order.</p>

        <div class="kitchen-food-list">
            ${foodRows || "<p>No food items found in customer menu.</p>"}
        </div>

        <div class="kitchen-special-editor">
            <h3>⭐ Update Today's Special</h3>

            <label>
                Special Food Name
                <input type="text"
                       id="kitchenSpecialNameInput"
                       placeholder="Enter today's special">
            </label>

            <label>
                Special Price (₹)
                <input type="number"
                       id="kitchenSpecialPriceInput"
                       min="1"
                       placeholder="Enter price">
            </label>

            <button type="button" id="kitchenUpdateSpecialButton">
                Update Today's Special
            </button>

            <p id="kitchenSpecialUpdateMessage"></p>
        </div>
    `;

    panel.querySelectorAll(".kitchen-food-row").forEach(function(row) {
        const food = decodeURIComponent(row.dataset.kitchenFood);
        row.querySelector(".kitchen-food-name").textContent = food;
    });

    const currentName = document.getElementById("customerSpecialName");

    const specialSection = document.querySelector(
        "#customerMenuSection .today-special"
    );

    const specialPrice = specialSection
        ? specialSection.querySelector(".food-price") ||
          specialSection.querySelector("strong")
        : null;

    if (currentName) {
        panel.querySelector("#kitchenSpecialNameInput").value =
            currentName.textContent.trim();
    }

    if (specialPrice) {
        const price = Number(
            specialPrice.textContent.replace(/[^\d.]/g, "")
        );

        if (price > 0) {
            panel.querySelector("#kitchenSpecialPriceInput").value = price;
        }
    }
}

// Kitchen food controls
document.getElementById("kitchenDashboard").addEventListener("click", function(event) {
    const saveButton = event.target.closest("[data-kitchen-save-food]");

    if (saveButton) {
        const row = saveButton.closest(".kitchen-food-row");
        const food = decodeURIComponent(row.dataset.kitchenFood);

        const available =
            row.querySelector("[data-kitchen-availability]").checked;

        foodAvailability[food] = available;
        updateCustomerFoodAvailability(food, available);

        alert(food + (available
            ? " is now available."
            : " is now unavailable."
        ));

        return;
    }

    if (event.target.closest("#kitchenUpdateSpecialButton")) {
        saveTodaysSpecial(
            document.getElementById("kitchenSpecialNameInput"),
            document.getElementById("kitchenSpecialPriceInput"),
            document.getElementById("kitchenSpecialUpdateMessage")
        );
    }
});

// ==========================================
// KITCHEN - CUSTOMER ORDERS
// ==========================================

function renderKitchenOrders() {
    const container = document.getElementById("kitchenOrders");

    const activeOrders = orders.filter(function(order) {
        return order.status === "Preparing";
    });

    if (activeOrders.length === 0) {
        container.innerHTML =
            "<p>No orders waiting for preparation.</p>";
        return;
    }

    container.innerHTML = activeOrders.map(function(order) {
        const items = Object.entries(order.items).map(function(entry) {
            return `<p>${entry[0]} × ${entry[1].quantity}</p>`;
        }).join("");

        return `
            <div class="staff-order-card">
                <h3>Order #${order.id}</h3>
                <p><strong>🪑 Table Number:</strong> ${order.tableNumber || "Not provided"}</p>
                ${items}
                <p><strong>Total: ₹${order.total}</strong></p>
                <span class="status-label">Preparing</span>
                <br>
                <button class="order-button"
                        data-ready="${order.id}"
                        type="button">
                    Mark as Ready ✓
                </button>
            </div>
        `;
    }).join("");
}

// Kitchen marks order Ready in MongoDB
document.getElementById("kitchenOrders").addEventListener(
    "click",
    async function(event) {

        const button = event.target.closest("[data-ready]");
        if (!button) return;

        const orderId = button.dataset.ready;
        button.disabled = true;

        try {
            const response = await fetch(
                `${API_URL}/api/orders/${orderId}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ status: "Ready" })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Status update failed.");
            }

            await loadBackendOrders();
            alert("Order marked as Ready!");

        } catch (error) {
            console.error("Kitchen status error:", error);
            alert("Unable to update order status.");
            button.disabled = false;
        }
    }
);

// ==========================================
// WAITER DASHBOARD
// ==========================================

function renderWaiterOrders() {
    const container = document.getElementById("waiterOrders");

    const readyOrders = orders.filter(function(order) {
        return order.status === "Ready";
    });

    if (readyOrders.length === 0) {
        container.innerHTML =
            "<p>No ready orders to serve right now.</p>";
        return;
    }

    container.innerHTML = readyOrders.map(function(order) {
        const items = Object.entries(order.items).map(function(entry) {
            return `<p>${entry[0]} × ${entry[1].quantity}</p>`;
        }).join("");

        return `
            <div class="staff-order-card">
                <h3>Order #${order.id}</h3>

                <p><strong>🪑 Table Number:</strong> ${order.tableNumber || "Not provided"}</p>

                <p><strong>Food Items:</strong></p>
                ${items}

                <p><strong>Total: ₹${order.total}</strong></p>

                <p class="waiter-tip">
                    💰 Customer Tip: ₹${Number(order.tip || 0).toFixed(2)}
                </p>

                <span class="status-label">Ready to Serve</span>
                <br>

                <button class="order-button"
                        data-served="${order.id}"
                        type="button">
                    Mark as Served ✓
                </button>
            </div>
        `;
    }).join("");
}

// Waiter marks order Served in MongoDB
document.getElementById("waiterOrders").addEventListener(
    "click",
    async function(event) {

        const button = event.target.closest("[data-served]");
        if (!button) return;

        const orderId = button.dataset.served;
        button.disabled = true;

        try {
            const response = await fetch(
                `${API_URL}/api/orders/${orderId}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ status: "Served" })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Status update failed.");
            }

            await loadBackendOrders();
            alert("Order marked as Served!");

        } catch (error) {
            console.error("Waiter status error:", error);
            alert("Unable to update order status.");
            button.disabled = false;
        }
    }
);

// ==========================================
// MANAGER - FOOD MANAGEMENT
// ==========================================

function renderManagerFood() {
    const container = document.getElementById("managerFoodList");
    container.innerHTML = "";

    backendFoods.forEach(function(food) {
        const row = document.createElement("div");
        row.className = "manager-food-row";
        row.dataset.id = food._id;

        row.innerHTML = `
            <strong class="manager-food-name"></strong>

            <label>
                Price ₹
                <input type="number" min="1" value="${food.price}" data-price-input>
            </label>

            <label class="availability-label">
                <input type="checkbox" data-availability
                    ${food.available ? "checked" : ""}>
                Available
            </label>

            <button class="order-button" type="button" data-save-food>
                Save
            </button>
        `;

        row.querySelector(".manager-food-name").textContent = food.name;
        container.appendChild(row);
    });
}

document.getElementById("managerFoodList").addEventListener("click", async function(event) {
    const button = event.target.closest("[data-save-food]");
    if (!button) return;

    const row = button.closest(".manager-food-row");
    const id = row.dataset.id;

    const newPrice = Number(row.querySelector("[data-price-input]").value);
    const available = row.querySelector("[data-availability]").checked;

    if (!Number.isFinite(newPrice) || newPrice < 1) {
        alert("Please enter a valid food price.");
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/foods/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                price: newPrice,
                available: available
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Update failed");
        }

        await loadBackendFoods();
        renderManagerFood();

        alert("Food details saved to MongoDB!");
    } catch (error) {
        console.error(error);
        alert("Unable to save food details. Please try again.");
    }
});

// ==========================================
// MANAGER - UPDATE TODAY'S SPECIAL
// ==========================================

document.getElementById("updateSpecialButton").addEventListener("click", function() {
    saveTodaysSpecial(
        document.getElementById("specialNameInput"),
        document.getElementById("specialPriceInput"),
        document.getElementById("specialUpdateMessage")
    );
});

// ==========================================
// MANAGER - ORDER SUMMARY
// ==========================================

function updateManagerSummary() {
    document.getElementById("managerOrderCount").textContent =
        orders.length;

    document.getElementById("managerPendingCount").textContent =
        orders.filter(function(order) {
            return order.status === "Preparing";
        }).length;

    document.getElementById("managerReadyCount").textContent =
        orders.filter(function(order) {
            return order.status === "Ready";
        }).length;

    document.getElementById("managerServedCount").textContent =
        orders.filter(function(order) {
            return order.status === "Served";
        }).length;
}

// ==========================================
// STAFF LOGOUT
// ==========================================

document.getElementById("staffLogoutButton").addEventListener("click", function() {
    staffDashboardSection.classList.add("hidden");
    loginSection.classList.add("hidden");
    customerMenuSection.classList.add("hidden");

    heroSection.classList.remove("hidden");

    window.scrollTo({ top: 0, behavior: "smooth" });
});

// ==========================================
// INITIAL MENU SETUP
// ==========================================

document.querySelectorAll(
    "#customerMenuSection .order-button[data-food]"
).forEach(function(button) {
    const food = button.dataset.food;

    if (foodAvailability[food] === undefined) {
        foodAvailability[food] = true;
    }

    updateCustomerFoodAvailability(food, foodAvailability[food]);
});

updateCart();

// ==========================================
// REMOVE ITEM FROM CUSTOMER CART
// ==========================================

document.addEventListener("click", function(event) {
    const removeButton = event.target.closest(".remove-cart-item");

    if (!removeButton) return;

    const foodName = removeButton.dataset.food;

    if (!foodName || !cart[foodName]) return;

    delete cart[foodName];

    updateCart();
});

// ==========================================
// CUSTOMER - HOTEL AND FOOD FEEDBACK
// ==========================================

let customerFeedback = [];

const feedbackForm = document.getElementById("feedbackForm");

feedbackForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const order = orders.find(function(item) {
        return item.id === currentCustomerOrderId;
    });

    if (!order) {
        alert("Order not found. Please try again.");
        return;
    }

    const hotelRating =
        document.getElementById("hotelRating").value;

    const food =
        document.getElementById("feedbackFood").value;

    const foodRating =
        document.getElementById("foodRating").value;

    const hotelComment =
        document.getElementById("hotelComment").value.trim();

    const foodComment =
        document.getElementById("foodComment").value.trim();

    if (!hotelRating || !food || !foodRating) {
        alert("Please select all required ratings.");
        return;
    }

    const feedback = {
        orderId: currentCustomerOrderId,
        hotelRating: Number(hotelRating),
        hotelComment: hotelComment,
        foodName: food,
        foodRating: Number(foodRating),
        foodComment: foodComment,
        date: new Date().toLocaleString()
    };

    customerFeedback.push(feedback);

    document.getElementById("feedbackMessage").textContent =
        "Thank you! Your feedback has been submitted successfully.";

    feedbackForm.reset();

    document.getElementById("feedbackFood").innerHTML =
        '<option value="">Select food item</option>';

    console.log("Customer Feedback:", customerFeedback);
});

// ==========================================
// LOAD EXISTING BACKEND DATA
// ==========================================

loadBackendOrders();
loadBackendFoods();

console.log("Hotel Shanthisagar CaféFlow loaded successfully!");
