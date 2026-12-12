import {test,expect} from '@playwright/test';

test('reserve adjacent seats, restore after reload and retrieve ticket',async ({page})=>{
  expect(new URL(process.env.TEST_DATABASE_URL!).hostname).toBe('127.0.0.1');
  await page.route('**/*',route=>{
    const {hostname}=new URL(route.request().url());
    return hostname==='127.0.0.1' ? route.continue() : route.abort();
  });
  await page.goto('/login?event=1');
  await page.locator('#email').fill('attendee@tickrflow.com');
  await page.locator('#password').fill('password123');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await expect(page).toHaveURL(/events\/1$/);
  await page.getByText('Find lowest-priced seats together').click();
  await expect(page.locator('button[data-seat][aria-pressed=true]')).toHaveCount(2);
  await page.getByText('Reserve Selected Seats').click();
  await expect(page.getByText('Hold Window Open')).toBeVisible();
  await page.reload();
  await page.getByText('Proceed to Verified Payment').click();
  await page.getByText('Confirm Mock Pay').click();
  await expect(page.getByText('Booking Confirmed!')).toBeVisible();
  await page.getByRole('button',{name:'My Tickets'}).click();
  await page.getByText('View QR').first().click();
  await expect(page.getByAltText('Ticket QR Pass')).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByText('Download QR ticket')).toBeInViewport();
});

test('sample login uses normal mobile checkout, QR and organizer check-in in one tab',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const calls:string[]=[];
  page.on('request',request=>{if(/\/api\/|checkout.razorpay/.test(request.url()))calls.push(request.url());});
  await page.goto('/login');
  await page.getByText('Log in as attendee').click();
  await page.locator('#events a[href="/events/3"]').click();
  await page.getByText('Find lowest-priced seats together').click();
  await page.getByRole('button',{name:'Reserve',exact:true}).click();
  await expect(page.getByText('Hold Window Open')).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Checkout',exact:true}).click();
  await page.getByText('Simulate payment').click();
  await expect(page.getByText('Booking Confirmed!')).toBeVisible();
  await page.getByRole('button',{name:'Tickets',exact:true}).click();
  const reference=await page.getByText(/^TF-SAMPLE-/).first().innerText();
  await page.getByText('View QR').first().click();
  await expect(page.locator('canvas')).toBeInViewport();
  await page.reload();
  await page.getByLabel('Toggle Navigation Menu').click();
  await page.getByText('Sign Out').click();
  await page.getByText('Log in as organizer').click();
  await expect(page).toHaveURL(/dashboard$/);
  await page.getByText(/Check in tickets/).first().click();
  for(const message of ['Admitted · 2 seat(s)','Already admitted.']){
    await page.getByLabel('Booking reference').first().fill(reference);
    await page.getByRole('button',{name:'Admit group'}).first().click();
    await expect(page.getByText(message,{exact:true})).toBeVisible();
  }
  expect(calls).toEqual([]);
});

test('homepage and sample organizer support event creation without publication',async ({page})=>{
  await page.goto('/');
  await expect(page.getByText(/Seat race|Concurrency lab|Attendee demo/)).toHaveCount(0);
  await page.getByRole('link',{name:'Organizers',exact:true}).first().click();
  await page.getByText('Follow sales').click();
  await expect(page.getByText(/Compare revenue/)).toBeVisible();
  await page.getByText('Organizer sign in').click();
  await page.getByText('Log in as organizer').click();
  await page.getByText('Create event',{exact:true}).click();
  await page.getByPlaceholder('e.g. Neon Horizon Festival').fill('Moonrise');
  await page.getByPlaceholder('e.g. Grand Arena, Mumbai').fill('Main Hall');
  await page.locator('input[type="datetime-local"]').fill('2035-12-20T19:30');
  await page.locator('textarea').fill('A night of contemporary jazz.');
  await page.getByText('Publish & Generate Grid').click();
  await expect(page.getByRole('heading',{name:'Moonrise'})).toBeVisible();
  await page.getByText('Sign Out').click();
  await page.getByText('Log in as attendee').click();
  await expect(page.getByRole('heading',{name:'Moonrise'})).toBeVisible();
  await page.goto('/demo/race');
  await expect(page).toHaveURL(/\/(#events)?$/);
});
