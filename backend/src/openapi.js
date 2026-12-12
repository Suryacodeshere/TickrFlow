// Shared schema builders keep request definitions aligned with the Express routes.
const text = {type:'string'};
const id = {type:'integer',minimum:1};
const selection = {eventId:id,seatIds:{type:'array',minItems:1,maxItems:10,uniqueItems:true,items:id}};
const held = {...selection,holdId:{type:'string',format:'uuid'}};
const email = {type:'string',format:'email'};
const password = {type:'string',format:'password'};
const auth = [{bearerAuth:[]}];
const schema = properties => ({type:'object',properties,required:Object.keys(properties)});
function operation(summary,body,security=[],created=false) {
  return {
    [body?'post':'get']:{
      summary,security,
      ...(body?{requestBody:{required:true,content:{'application/json':{schema:schema(body)}}}}:{}),
      responses:{
        [created?201:200]:{description:created?'Created':'Success'},
        400:{description:'Invalid request or signature'},
        401:{description:'Missing or expired session'},
        403:{description:'Insufficient permissions'},
        409:{description:'Seat conflict, expired hold or already used ticket'},
        429:{description:'Too many requests'}
      }
    }
  };
}
const categories={type:'object',additionalProperties:schema({price:{type:'number',minimum:1},rows:{type:'array',items:text}})};
export default {
  openapi:'3.0.3',
  info:{title:'TickrFlow API',version:'1.0.0',description:'Read-only documentation. Prices are in INR. Holds last five minutes. Use a local development database for test writes.'},
  components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'}}},
  paths:{
    '/health':operation('Process health'),
    '/ready':operation('Database readiness'),
    '/api/auth/signup':operation('Register an attendee',{email,password:{...password,minLength:10},name:text},[],true),
    '/api/auth/login':operation('Get a session token',{email,password}),
    '/api/auth/google':operation('Verify a Google identity token',{token:text}),
    '/api/events':{
      ...operation('List upcoming events and unsold counts'),
      ...operation('Create an event as an organizer',{title:text,description:text,date:{type:'string',format:'date-time'},location:text,rows:{type:'array',items:text},seatsPerRow:id,seatCategories:categories},auth,true)
    },
    '/api/events/{id}':{...operation('View seats and active holds',null,[{},...auth]),parameters:[{in:'path',name:'id',required:true,schema:id}]},
    '/api/events/dashboard':operation('Organizer sales and attendance',null,auth),
    '/api/bookings/lock':operation('Reserve a group and return holdId and heldUntil',selection,auth),
    '/api/bookings/unlock':operation('Release the current hold',held,auth),
    '/api/bookings/order':operation('Create or reuse a payment order',held,auth,true),
    '/api/bookings/verify':operation('Verify capture and settle the booking',{razorpayOrderId:text,razorpayPaymentId:text,razorpaySignature:text},auth),
    '/api/bookings/webhook':{...operation('Razorpay signed raw JSON',{event:text,payload:{type:'object'}}),parameters:[{in:'header',name:'X-Razorpay-Signature',required:true,schema:text}]},
    '/api/bookings/my-bookings':{...operation('Retrieve up to 20 bookings',null,auth),parameters:[{in:'query',name:'before',schema:id}]},
    '/api/bookings/check-in':operation('Admit a group once as the owning organizer',{eventId:id,bookingRef:text},auth),
    '/api/demo/race':operation('Run a timed, isolated Redis competition',{count:{type:'integer',enum:[10,25,50]}})
  }
};
