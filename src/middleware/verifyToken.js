import jwt from "jsonwebtoken"

export const verifyAccessToken = (req,res,next)=>{
    try{
        const authHeader = req.headers.authorization

        if(!authHeader || !authHeader.startsWith("Bearer ")){
            return res.status(401).json({message:"Access Token Required"})
        }

        const accessToken = authHeader.split(" ")[1]
        const decoded = jwt.verify(accessToken, process.env.JWT_ACCESS_SECRET,)

        req.user={userID:decoded.userID}

        next()
    }catch(error){
        console.log(error.message)
        return res.status(401).json({
            message: "Invalid or expired access token"
        });
    }
    
}