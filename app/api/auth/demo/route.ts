import { NextRequest,NextResponse } from "next/server";
import { readJsonBody,errorResponse } from "../../../../lib/http";
import { getStore } from "../../../../lib/store";
import { setLoginCookie,verifyPassword } from "../../../../lib/auth";
import { isAuthorizedAccount } from "../../../../lib/domain/accounts";
import { rateLimit } from "../../../../lib/rate-limit";
export async function POST(request:NextRequest) {
  const local = process.env.NODE_ENV !== "production" && process.env.KHELGRID_LOCAL_DATA === "1";
  const enabled = local || process.env.KHELGRID_PUBLIC_DEMO === "1";
  if (!enabled) return NextResponse.json({error:"Quick login is available only in the competition demo environment. Sign in with your academy account here."},{status:403});
  try{
    const limited=await rateLimit(request,"demo-login","",20,60000);if(limited)return limited;
    const body=await readJsonBody(request);
    const names = {coach:"coach.jan",player:"player.aarav",scout:"scout.rohan"} as const;
    const username=typeof body?.role==="string" && Object.hasOwn(names,body.role) ? names[body.role as keyof typeof names] : undefined;
    if(!username)return NextResponse.json({error:"Choose a demo role."},{status:400});
    const store=await getStore();
    if(store.academies.length!==1||store.academies[0].id!=="academy-demo")return NextResponse.json({error:"This environment is not an isolated demo."},{status:403});
    const user=store.users.find(row=>row.username===username&&row.role===body?.role&&row.academyId==="academy-demo");
    if(!user||user.status!=="active"||!isAuthorizedAccount(store,user)||!await verifyPassword("demo123",user.passwordSalt,user.passwordHash))return NextResponse.json({error:"Demo account unavailable."},{status:403});
    await setLoginCookie(user);
    return NextResponse.json({ok:true});
  }catch(error){return errorResponse(error)}
}
