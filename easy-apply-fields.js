export function knownApplicationAnswer(label, profile) {
  const explicit=profile.applicationAnswers?.[label];
  if(explicit!==undefined) return String(explicit);
  const question=label.toLowerCase().replace(/\*/g,'').trim();
  if(/^first name$/.test(question)) return profile.firstName;
  if(/^last name$/.test(question)) return profile.lastName;
  if(/^email(?: address)?$/.test(question)) return profile.email;
  if(/^(?:phone )?country code$/.test(question)) return profile.phoneCountryCode || (/^\+91/.test(profile.phone || '')?'+91':null);
  if(/^(?:mobile )?phone(?: number)?$|^mobile number$/.test(question)) {
    const dial=profile.phoneCountryCode || (/^\+91/.test(profile.phone || '')?'+91':null);
    return dial && profile.phone?.startsWith(dial)?profile.phone.slice(dial.length).trim():profile.phone;
  }
  if(/^linkedin(?: profile)?(?: url)?$/.test(question)) return profile.linkedin;
  if(/^github(?: url)?$/.test(question)) return profile.github;
  if(/^(?:total |overall )?(?:years of (?:professional |work )?experience|work experience(?: in years)?)$/.test(question)) return String(profile.facts?.yearsOfExperience ?? '');
  return null;
}

export async function fillEasyApplyStep(dialog,profile) {
  const inputs=dialog.locator('input:visible,textarea:visible,select:visible');
  const unknownRequired=[];
  for(let i=0;i<await inputs.count();i++) {
    const input=inputs.nth(i);
    const field=await input.evaluate(el=>({tag:el.tagName,type:el.type,
      label:el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label') || '',
      value:el.value,disabled:el.disabled,required:el.required || el.getAttribute('aria-required')==='true' || (el.labels?.[0]?.textContent || '').includes('*')}));
    if(field.disabled || ['submit','button','file','hidden'].includes(field.type)) continue;
    const answer=knownApplicationAnswer(field.label,profile);
    if(field.required && (answer===null || answer===undefined || answer==='')) unknownRequired.push(`Verify answer: ${field.label || 'Unlabelled field'}`);
    if(answer===null || answer===undefined || answer==='')continue;
    if(field.type==='checkbox') {
      if(/^(true|yes)$/i.test(answer))await input.check();
      else if(/^(false|no)$/i.test(answer))await input.uncheck();
      continue;
    }
    if(field.type==='radio') {if(/^(true|yes)$/i.test(answer))await input.check();continue;}
    if(field.tag==='SELECT') {
      const options=await input.locator('option').evaluateAll(els=>els.map(el=>({label:el.textContent.trim(),value:el.value})));
      const option=options.find(option=>option.label.toLowerCase()===String(answer).toLowerCase()
        || (/country code/i.test(field.label) && option.label.endsWith(`(${answer})`)));
      if(option)await input.selectOption(option.value);
      else unknownRequired.push(`No matching option for ${field.label}`);
    }else await input.fill(String(answer));
  }
  const invalid=await inputs.evaluateAll(els=>els.filter(el=>{
    if(el.disabled || ['hidden','file','submit','button'].includes(el.type))return false;
    const label=el.labels?.[0]?.textContent || '';
    const required=el.required || el.getAttribute('aria-required')==='true' || label.includes('*');
    return (required && (!el.checkValidity() || (!el.value && !['checkbox','radio'].includes(el.type)))) || el.getAttribute('aria-invalid')==='true';
  }).map(el=>el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label') || el.name || el.id || 'Unanswered required field'));
  const unsupported=await dialog.locator('[aria-required="true"]:visible').evaluateAll(els=>els
    .filter(el=>!['INPUT','SELECT','TEXTAREA'].includes(el.tagName))
    .map(el=>`Unsupported required control: ${el.getAttribute('aria-label') || el.getAttribute('role') || el.textContent?.trim().slice(0,100)}`));
  return [...new Set([...unknownRequired,...invalid,...unsupported])];
}
