import { NextRequest,NextResponse } from "next/server";
import { readJsonBody,errorResponse } from "../../../../lib/http";
import { getStore } from "../../../../lib/store";
import { setLoginCookie,verifyPassword } from "../../../../lib/auth";
import { isAuthorizedAccount } from "../../../../lib/domain/accounts";
import { rateLimit } from "../../../../lib/rate-limit";
export async function POST(request:NextRequest) {
  if(process.env.NODE_ENV==="production"||process.env.KHELGRID_LOCAL_DATA!=="1")return NextResponse.json({error:"Unavailable."},{status:404});
  try{
    const limited=await rateLimit(request,"demo-login","",20,60000);if(limited)return limited;
    const body=await readJsonBody(request);
    const names:Record<string,string>={coach:"coach.jan",player:"player.aarav",scout:"scout.rohan"};
    const username=typeof body?.role==="string"?names[body.role]:undefined;
    if(!username)return NextResponse.json({error:"Choose a demo role."},{status:400});
    const store=await getStore();
    if(store.academies.length!==1||store.academies[0].id!=="academy-demo")return NextResponse.json({error:"This environment is not an isolated demo."},{status:403});
    const user=store.users.find(row=>row.username===username&&row.academyId==="academy-demo");
    if(!user||user.status!=="active"||!isAuthorizedAccount(store,user)||!await verifyPassword("demo123",user.passwordSalt,user.passwordHash))return NextResponse.json({error:"Demo account unavailable."},{status:403});
    await setLoginCookie(user);
    return NextResponse.json({ok:true});
  }catch(error){return errorResponse(error)}
}
