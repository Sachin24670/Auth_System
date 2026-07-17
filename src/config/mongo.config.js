import mongoose from "mongoose";

export const DB_CONNECT = async()=>{
    try{
        await  mongoose.connect(process.env.MONGO_URL);
        console.log("MongoDB Connection Successful")

    }catch(error){
        console.log(`Error: ${error.message}`)
    }
}