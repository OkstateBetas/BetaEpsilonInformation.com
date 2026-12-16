-- Officer-only query. Run in SQL Editor immediately before sending each newsletter.
-- Export privately; never publish or commit the results, and never mass-CC recipients.
select u.email, p.first_name, p.last_name,
 'https://okstatebetas.com/alumni/unsubscribe/#token=' || p.unsubscribe_token::text as unsubscribe_link
from public.alumni_profiles p
join auth.users u on u.id=p.id
where p.newsletter and u.email_confirmed_at is not null and u.email is not null
order by p.last_name,p.first_name;
