/** Gregorian Asia/Kolkata business date, with a four-digit CE year.
 * Use IANA zone history rather than assuming a fixed modern UTC offset. */
const kolkataCalendar=new Intl.DateTimeFormat('en-US',{
 timeZone:'Asia/Kolkata',calendar:'gregory',numberingSystem:'latn',era:'short',year:'numeric',month:'2-digit',day:'2-digit'
});
export function formatKolkataDateOnly(date:Date):string{
 const utcYear=date.getUTCFullYear();
 if(!Number.isFinite(utcYear)||utcYear<1||utcYear>9999)throw new RangeError('Date outside supported range');
 const parts=kolkataCalendar.formatToParts(date);
 const year=parts.find(p=>p.type==='year')?.value,month=parts.find(p=>p.type==='month')?.value,day=parts.find(p=>p.type==='day')?.value,era=parts.find(p=>p.type==='era')?.value;
 if(era!=='AD'||!year||!/^[1-9][0-9]{0,3}$/.test(year)||!month||!/^[0-9]{2}$/.test(month)||!day||!/^[0-9]{2}$/.test(day))throw new RangeError('Date outside supported range');
 return year.padStart(4,'0')+'-'+month+'-'+day;
}
