const mongoose = require("mongoose");

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Falta MONGODB_URI en .env");

  await mongoose.connect(uri);
  console.log("✅ MongoDB conectado");
}

module.exports = { connectMongo };
