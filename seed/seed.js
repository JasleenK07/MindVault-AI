/* Loads the story library into MongoDB.  Run:  npm run seed
   Safe to run many times: it only ADDS stories whose slug does not exist yet,
   so stories edited by an admin are never overwritten. */
require("dotenv").config();
const mongoose = require("mongoose");
const { connectDB, Story } = require("../models");
const stories = require("./stories.json");

(async () => {
  try {
    await connectDB();
    let added = 0;
    for (const s of stories) {
      const res = await Story.updateOne({ slug: s.slug }, { $setOnInsert: { ...s, active: true } }, { upsert: true });
      if (res.upsertedCount) added += 1;
    }
    const total = await Story.countDocuments();
    console.log(`Seed complete: ${added} new stories added, ${total} total in the database.`);
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
