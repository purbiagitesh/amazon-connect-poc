async function bookRoom(event) {
    try {
        const intent = event.sessionState.intent;
        const slots = intent.slots;
        const sessionAttributes = event.sessionState.sessionAttributes || {};

        const customerName = slots.customerName?.value?.interpretedValue;
        const roomType = slots.roomType?.value?.interpretedValue;
        const confirmationState = intent.confirmationState;

        // ✅ STEP 1: Ask customer name
        if (!customerName) {
            return elicitSlot(intent, "customerName", "May I know your name?");
        }

        // ✅ STEP 2: Ask room type
        if (!roomType) {
            return elicitSlot(intent, "roomType", `Hi ${customerName}, what type of room would you like? Standard, Deluxe, or Suite?`);
        }

        // ================= PRICE CONFIRMATION =================
        // Show price only once
        if (!sessionAttributes.priceShown && !sessionAttributes.retryRoomSelection) {

            let price = "";

            if (roomType.toLowerCase() === "deluxe") {
                price = "₹5000 per night";
            } else if (roomType.toLowerCase() === "standard") {
                price = "₹3000 per night";
            } else {
                price = "₹2000 per night";
            }

            return {
                sessionState: {
                    dialogAction: {
                        type: "ConfirmIntent"
                    },
                    intent: {
                        ...intent,
                        state: "InProgress"
                    },
                    sessionAttributes: {
                        ...sessionAttributes,
                        priceShown: "true"
                    }
                },
                messages: [
                    {
                        contentType: "ImageResponseCard",
                        imageResponseCard: {
                            title: `${roomType} room costs ${price}`,
                            subtitle: "Do you want to continue?",
                            buttons: [
                                { text: "Yes", value: "Yes" },
                                { text: "No", value: "No" }
                            ]
                        }
                    }
                ]
            };
        }

        // ================= HANDLE NO (FIRST TIME) =================
        if (confirmationState === "Denied" && !sessionAttributes.retryRoomSelection) {
            return {
                sessionState: {
                    dialogAction: {
                        type: "ConfirmIntent"
                    },
                    intent: {
                        ...intent,
                        state: "InProgress"
                    },
                    sessionAttributes: {
                        ...sessionAttributes,
                        retryRoomSelection: "asked"
                    }
                },
                messages: [
                    {
                        contentType: "PlainText",
                        content: "Would you like to choose another room type?"
                    }
                ]
            };
        }

        // ================= HANDLE YES (RETRY ROOM) =================
        if (
            confirmationState === "Confirmed" &&
            sessionAttributes.retryRoomSelection === "asked"
        ) {

            const updatedSlots = {
                ...intent.slots,
                roomType: null
            };

            return {
                sessionState: {
                    dialogAction: {
                        type: "ElicitSlot",
                        slotToElicit: "roomType"
                    },
                    intent: {
                        ...intent,
                        slots: updatedSlots,
                        state: "InProgress"
                    },
                    sessionAttributes: {
                        ...sessionAttributes,
                        retryRoomSelection: null,
                        priceShown: null
                    }
                },
                messages: [
                    {
                        contentType: "PlainText",
                        content: "Sure 😊 Please select a room type."
                    }
                ]
            };
        }

        // ================= HANDLE NO (SECOND TIME → EXIT) =================
        if (
            confirmationState === "Denied" &&
            sessionAttributes.retryRoomSelection === "asked"
        ) {
            return closeResponse(intent.name, "Okay, thank you. Have a great day!");
        }

        // ================= CONTINUE BOOKING =================

        if (!slots.checkInDate?.value) {
            return elicitSlot(intent, "checkInDate", "Please provide check-in date.");
        }

        if (!slots.checkOutDate?.value) {
            return elicitSlot(intent, "checkOutDate", "Please provide check-out date.");
        }

        // ================= FINAL BOOKING =================

        const bookingId = "BKG" + Date.now();

        const item = {
            bookingId,
            customerName,
            roomType,
            checkInDate: slots.checkInDate.value.interpretedValue,
            checkOutDate: slots.checkOutDate.value.interpretedValue,
            phoneNumber: event.sessionId,
            status: "CONFIRMED",
            createdAt: new Date().toISOString()
        };

        await db.send(new PutCommand({
            TableName: TABLE,
            Item: item
        }));

        return closeResponse(
            intent.name,
            `Thank you ${customerName}, your booking is confirmed. Booking ID is ${bookingId}`
        );

    } catch (error) {
        console.error("Booking Error:", error);

        return failureResponse(
            event.sessionState.intent.name,
            "Sorry, booking failed. Please try again."
        );
    }
}
