// node test/calc.mjs : checks the calculator's sums, percent, units and display without a browser
import assert from 'assert';import fs from 'fs';
const src=fs.readFileSync(new URL('../web/tools/calc.js',import.meta.url),'utf8');
const{calc,show}=new Function(src.replace('Notch.tool(','return{calc,show};Notch.tool('))();
const run=q=>{try{return show(calc(q))}catch(e){if(typeof e!=='string')throw e;return e}};
for(const[q,want]of Object.entries({
 '0.1+0.2':'0.3','0.3-0.1*3':'0','1.005*1000':'1,005','4.35*100':'435','1000000.1-1000000':'0.1','(2^0.5)^2-2':'0','0*-5':'0','1e-20+1e-20':'2e-20','1e-150+1e-150':'2e-150','0+0':'0','1-1/3-1/3-1/3':'0','1e15+1-1e15':'1','1+0.000000001':'1.000000001','0.12345678':'0.12345678',
 '2+3×4':'14','10−4−3':'3','100/10/2':'5','2^3^2':'512','-2^2':'-4','(-2)^2':'4','2^-1':'0.5','5×−3':'-15','--5':'5','2(3+4)':'14','6/2(1+2)':'9','(1+2':'3','5 x 3':'15','7–2':'5','.5+5.':'5.5',
 '200+10%':'220','200-10%':'180','100+10%+10%':'121','200*10%':'20','50%':'0.5','10/5%':'200','100+(10%)':'100.1','10% of 50':'5','(48.5*3)+12%':'162.96',
 '1/0':'Can’t divide by zero','0/0':'Can’t divide by zero','5/(2-2)':'Can’t divide by zero','0^-1':'Can’t divide by zero','(-8)^.5':'No real answer','9^999':'Too big to show',
 '1234567890123+1':'1,234,567,890,124','9007199254740990+1':'9,007,199,254,740,991','12345678901234567890':'1.2345679e19','1/3':'0.3333333333','0.333333333333333*3':'1','0.666666666666667*3':'2',
 '$1,234.50 + 1 =':'1,235.5','12,34,567+1':'1,234,568','1,234,567+1':'1,234,568',
 '1,234×2':'2,468','0,125*8':'Not quite finished','1.234,567':'Not quite finished',
 '5+':'Not quite finished','1.2.3':'Not quite finished','5)':'Not quite finished','1,5':'Not quite finished','':'Not quite finished','5 km':'Try a unit pair, like 5 km in miles',
 '32 f in c':'0°C','72 f in c':'22.2222°C','-40 c to f':'-40°F','0 c in kelvin':'273.15 K','5 km in miles':'3.1069 miles','1.5 gb in mb':'1,500 mb','2+3 feet in inches':'60 inches','5 in in cm':'12.7 cm','1 kg in km':'Those units don’t match',
}))assert.equal(run(q),want,q);
console.log('calculator ok');
