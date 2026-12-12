// This module has no network fallback. Both sample roles share only this tab's data.
import {indiaDay} from '@/components/Insights';

type Seat={id:number;row:string;number:number;category:string;price:number;status:'BOOKED'|'AVAILABLE'};
type Show={id:number;title:string;description:string;location:string;date:string;seats:Seat[]};
type Hold={ids:number[];key:string;until:number};
type Sale={eventId:number;ids:number[];bookingRef:string;totalAmount:number;createdAt:string;checkedInAt?:string};
type Store={shows:Show[];holds:Record<number,Hold>;sales:Sale[];start:number};
type Input=Omit<Show,'id'|'seats'> & {rows:string[];seatsPerRow:number;seatCategories:Record<string,{rows:string[];price:number}>};
const key='tf-sample-v2';
const day=86400000;

function inventory({rows,seatsPerRow,seatCategories}:Input):Seat[] {
  if(!rows.length||new Set(rows).size!==rows.length||!Number.isInteger(seatsPerRow)||seatsPerRow<1||rows.length*seatsPerRow>1000)
    throw Error('Choose distinct rows with up to 1,000 seats in total.');
  return rows.flatMap((row,i)=>{
    const tiers=Object.entries(seatCategories).filter(([,t])=>t.rows.includes(row));
    if(tiers.length!==1||!tiers[0][0].trim()||!(tiers[0][1].price>0))throw Error('Assign each row to one priced tier.');
    const [category,tier]=tiers[0];
    return Array.from({length:seatsPerRow},(_,j)=>({
      id:i*seatsPerRow+j+1,row,number:j+1,category,price:tier.price,status:'AVAILABLE' as const
    }));
  });
}

function seed():Store {
  const start=Date.now();
  const shows=[
    ['Midnight Echoes','Skyline Theatre, Bengaluru','Indie rock under the stars.','2027-03-13T14:00Z'],
    ['The Punchline Club','Studio Nine, Hyderabad','A close-up stand-up showcase.','2027-05-22T14:30Z'],
    ['Monsoon Jazz Sessions','Harbour Hall, Mumbai','An acoustic set for piano, bass and brass.','2027-08-07T13:00Z'],
    ['Neon Circuit Festival','Prism Arena, Pune','Electronic music on a festival stage.','2027-12-18T13:30Z']
  ].map(([title,location,description,date],i)=>{
    const rows='ABCDEFGH'.slice(0,[5,4,6,8][i]).split('');
    const info={title,location,description,date:new Date(Date.parse(date)>start?date:start+(i+1)*30*day).toISOString()};
    const seats=inventory({...info,rows,seatsPerRow:[12,8,10,14][i],seatCategories:{
      VIP:{rows:['A','B'],price:1800},General:{rows:rows.slice(2,-1),price:1100},Balcony:{rows:rows.slice(-1),price:650}
    }});
    for(const seat of seats) if(seat.row!==rows.at(-1)&&(seat.id*7+i)%11<4+i)seat.status='BOOKED';
    return {...info,id:i+3,seats};
  });
  return {shows,start,holds:{},sales:[]};
}

function report(store:Store,show:Show){
  const sales=store.sales.filter(s=>s.eventId===show.id);
  const held=store.holds[show.id]?.ids??[];
  const sold=show.seats.filter(s=>s.status==='BOOKED');
  const recent=new Map<string,{day:string;orders:number;revenue:number}>();
  function record(time:number,amount:number){
    const date=indiaDay(time);
    const row=recent.get(date)??{day:date,orders:0,revenue:0};
    row.orders++;
    row.revenue+=amount;
    recent.set(date,row);
  }
  const purchased=new Set(sales.flatMap(s=>s.ids));
  const original=sold.filter(s=>!purchased.has(s.id));
  original.forEach(s=>record(store.start-((s.id*7+show.id)%30)*day,s.price));
  sales.forEach(s=>record(Date.parse(s.createdAt),s.totalAmount));
  const tiers=Array.from(new Set(show.seats.map(s=>s.category)),category=>{
    const seats=show.seats.filter(s=>s.category===category);
    return {category,capacity:seats.length,sold:seats.filter(s=>s.status==='BOOKED').length,held:seats.filter(s=>held.includes(s.id)).length};
  });
  return {...show,totalSeats:show.seats.length,booked:sold.length,remaining:show.seats.length-sold.length,
    revenue:sold.reduce((sum,s)=>sum+s.price,0),admitted:sales.filter(s=>s.checkedInAt).length,
    tiers,daily:[...recent.values()]};
}

export function sampleRequest(role:string,url:string,init?:RequestInit):Response {
  const fail=(error:string)=>Response.json({error},{status:400});
  try {
    const saved=sessionStorage.getItem(key);
    const db:Store=saved?JSON.parse(saved):seed();
    const send=(data:unknown)=>{
      sessionStorage.setItem(key,JSON.stringify(db));
      return Response.json(data);
    };
    const now=Date.now();
    for(const id of Object.keys(db.holds))if(db.holds[+id].until<=now)delete db.holds[+id];
    const {pathname,searchParams}=new URL(url);
    const body=JSON.parse(String(init?.body??'{}'));
    const organizer=role==='ORGANIZER';
    if(pathname==='/api/events'&&init?.method==='POST'){
      if(!organizer||!(Date.parse(body.date)>now))return fail('Choose a future date.');
      const {title,date,location,description}=body;
      const show={id:db.shows.length+3,title,date,location,description,seats:inventory(body)};
      db.shows.push(show);
      return send(show);
    }
    if(pathname==='/api/events'||(pathname==='/api/events/dashboard'&&organizer))
      return send(db.shows.map(show=>report(db,show)));
    if(pathname==='/api/bookings/my-bookings'){
      const before=Number(searchParams.get('before'))||Infinity;
      return send(db.sales.map((sale,i)=>{
        const event=db.shows.find(s=>s.id===sale.eventId)!;
        return {...sale,id:i+1,event,status:'CONFIRMED',qrCode:sale.checkedInAt?null:sale.bookingRef,
          seats:event.seats.filter(s=>sale.ids.includes(s.id)).map(seat=>({seat}))};
      }).filter(s=>s.id<before).reverse().slice(0,20));
    }
    const eventId=Number(body.eventId??pathname.split('/').at(-1));
    const show=db.shows.find(s=>s.id===eventId);
    if(!show)return fail('Event unavailable in this session.');
    const hold=db.holds[eventId];
    if(pathname==='/api/events/'+eventId){
      return send({...show,serverTime:new Date(now).toISOString(),seats:show.seats.map(s=>{
        const mine=hold?.ids.includes(s.id)??false;
        return {...s,mine,isLocked:mine,holdId:mine?hold.key:undefined,heldUntil:mine?new Date(hold.until).toISOString():null};
      })});
    }
    if(pathname==='/api/bookings/check-in'&&organizer){
      const ticket=db.sales.find(s=>s.eventId===eventId&&s.bookingRef===body.bookingRef);
      if(!ticket)return fail('Ticket not found for this event.');
      if(ticket.checkedInAt)return fail('Already admitted.');
      ticket.checkedInAt=new Date(now).toISOString();
      return send({admitted:ticket.ids.length});
    }
    if(pathname==='/api/bookings/lock'){
      const ids:number[]=body.seatIds;
      if(hold||!ids.length||ids.length>10||new Set(ids).size!==ids.length||
        ids.some(id=>!show.seats.some(s=>s.id===id&&s.status==='AVAILABLE')))return fail('Choose available seats.');
      db.holds[eventId]={key:'TF-SAMPLE-'+crypto.randomUUID().slice(0,8).toUpperCase(),ids,until:now+300000};
      return send({ok:true});
    }
    if(!hold||hold.key!==(body.holdId??body.razorpayOrderId))return fail('Hold expired. Choose seats again.');
    const seats=show.seats.filter(s=>hold.ids.includes(s.id));
    const amount=seats.reduce((sum,s)=>sum+Math.round(s.price*100),0)/100;
    if(pathname==='/api/bookings/order')return send({isMock:true,amount,bookingRef:hold.key,razorpayOrderId:hold.key});
    if(pathname==='/api/bookings/verify'){
      seats.forEach(s=>s.status='BOOKED');
      db.sales.push({eventId,ids:hold.ids,bookingRef:hold.key,totalAmount:amount,createdAt:new Date(now).toISOString()});
    }else if(pathname!=='/api/bookings/unlock')return fail('Action unavailable.');
    delete db.holds[eventId];
    return send({ok:true});
  }catch(error){return fail(error instanceof Error?error.message:'Could not save changes to this tab.');}
}
