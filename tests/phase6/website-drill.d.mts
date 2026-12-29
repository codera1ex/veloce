export function startPrivateLanding(gym: string, key: Buffer, cert: Buffer, registration?:boolean): Promise<{origin:string;close:()=>Promise<void>}>;
