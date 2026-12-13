import { ink, cubic } from "./brush.mjs";

const black = "#14131e",
  deep = "#211f2b",
  slate = "#353243";
const moon = "#8e90bb",
  gold = "#ffbd63",
  leather = "#674639";

function profile(ctx, time, dip) {
  const p = (d, color, edge, w) => ink(ctx, d, color, edge, w);
  const hair = (c, ...points) => cubic(ctx, c, ...points);
  ctx.save();
  ctx.translate(411, 150);
  ctx.rotate(0.25 * dip - 0.015 * Math.sin(2 * time));
  ctx.translate(-411, -150);
  p(
    "M400 134L397 158L421 165L426 145L433 149Q436 149 436 144L437 140L440 139L437 133L437 119L417 112L406 123Z",
    "#efab70",
    black,
  );
  p("M405 142L418 141L432 149L425 149L422 161L412 149L400 148Z", "#a15e49");
  p("M436 130L430 127L419 135L411 130L419 113L435 119Z", "#b46b51");
  p(
    "M436 128L432 125L429 126L433 126ZM432 131L436 130L435 135L434 135Z",
    black,
  );
  p("M436 142L433 142L436 143Z", leather);
  p("M438 134L440 139L437 140M436 144L434 149L430 148", null, "#ffda85", 0.95);
  p("M418 134C412 127 410 139 417 141L421 139", "#d88857", black, 0.7);
  p("M415 136Q415 132 419 138L416 137L417 139", leather);
  p("M418 141L418 145", null, gold, 0.7);
  p("M418 143Q414 149 420 147Z", "#5ca1a8", black, 0.6);
  ctx.translate(423, 115);
  ctx.rotate(0.034 * Math.sin(time * 3 + 1) + dip * 0.07);
  ctx.translate(-423, -115);
  p(
    "M428 121Q429 132 422 136L424 130Q417 133 414 130Q410 135 416 141Q411 149 407 145Q404 153 398 148L402 145Q389 147 392 139Q382 137 389 131Q380 124 394 120C389 112 401 111 402 108Q402 103 410 106C416 100 431 103 434 111Q446 112 442 120Q441 115 436 116Q447 122 442 130Q441 124 437 123L438 130Z",
    deep,
    black,
    1.4,
  );
  p(
    "M386 126Q399 119 407 113L403 117Q414 117 421 108Q415 121 398 124L408 119L396 121ZM403 137Q409 136 418 120Q416 130 414 131L421 127L411 137Z",
    "#51454b",
  );
  p(
    "M392 134Q408 130 413 121Q409 134 398 137L403 134Q395 143 389 138ZM419 129Q432 116 426 110Q435 116 427 127L430 123L425 131ZM400 143L410 137L406 146L411 143L407 148Z",
    black,
  );
  hair(moon, [382, 131, 0], [384, 119, 3], [395, 123, 1], [402, 114, 0]);
  hair(moon, [388, 121, 0], [397, 118, 1], [394, 107, 1.6], [404, 110, 0]);
  hair(gold, [414, 109, 0], [403, 94, 1.9], [418, 98, 1], [415, 106, 0]);
  hair(gold, [415, 104, 0], [433, 100, 2], [430, 118, 2.6], [446, 111, 0]);
  hair(gold, [426, 102, 0], [438, 97, 1.8], [441, 109, 0.8], [430, 110, 0]);
  hair(gold, [431, 111, 0], [450, 114, 2.1], [440, 124, 1.2], [447, 125, 0]);
  hair(black, [429, 116, 2], [428, 130, 2.6], [419, 133, 1.8], [427, 138, 0]);
  hair(
    "#826264",
    [400, 114, 0],
    [406, 105, 1.4],
    [415, 104, 1.8],
    [422, 106, 0],
  );
  hair(moon, [400, 138, 0], [384, 134, 1.1], [394, 145, 1.4], [382, 144, 0]);
  ctx.restore();
}

function boots(ctx, dip) {
  const p = (d, color, edge, w) => ink(ctx, d, color, edge, w);
  const x = 424 + dip * 24,
    y = 407 + dip * 28;
  p(
    "M338 389L383 410L365 487L368 506L391 515L388 522H345L342 512L347 494L344 494L349 468L343 451L347 430Z",
    black,
    black,
    1.5,
  );
  p("M353 422L372 439L346 454L361 451L350 462L350 471L347 462L343 453Z", slate);
  p("M349 466L359 481L345 493L353 483ZM345 507L360 511L345 511Z", "#3b3032");
  p(
    `M${368 - 45 * dip} ${362 + 30 * dip}Q${x + 5} ${y - 12} ${x} ${y}L${x - 5} ${y + 18}L407 452L411 458L402 463L396 479L373 481L370 462L365 458L372 446L344 398Z`,
    "#41393a",
    black,
    1.4,
  );
  p(
    `M356 423L${x} ${y}L382 446L405 437L389 451L406 455L380 454L373 475L368 461L375 444Z`,
    deep,
  );
  p(
    "M372 464L399 468L394 505L400 514L419 521Q426 524 424 530L421 533H388L374 531L368 532L367 523L371 513L369 505L372 494L369 490Z",
    "#332c32",
    black,
    1.7,
  );
  p(
    "M377 476L396 478L381 488L394 484L372 501L383 502L372 508L380 514L374 510L368 519L371 508L369 505L372 495L369 489Z",
    black,
  );
  p(
    "M390 484L382 496L393 493L389 508L398 517L408 522L416 521L422 525L406 526L382 516L395 519L385 509L391 506L378 503Z",
    "#725346",
  );
  p("M368 527L383 528L399 530L424 528L421 533H386L369 532Z", black);
  p("M371 468L402 471L400 481L371 478Z", leather, black);
  p("M392 471L400 472L398 479L391 478ZM399 475L396 475", null, "#c48842", 1.4);
  p(
    "M379 473L386 474M382 502L388 506M393 517L401 514M398 520L406 516M404 521L411 518",
    null,
    black,
    1.8,
  );
  p(
    `M${x} ${y}L${x - 5} ${y + 18}L407 452L411 458L401 467M400 482L394 504L401 513L421 522L425 528`,
    null,
    "#d99b58",
    1.2,
  );
}

function tails(ctx, bend, wind, light) {
  function cloth(d, color, edge, w) {
    const path = d.replace(/(\d+) (\d+)/g, (_, a, b) => {
      const x = +a,
        y = +b;
      const top = Math.max(0, Math.min(1, (400 - y) / 140));
      const trailing = Math.max(0, (381 - x) / 165);
      const knee = Math.max(0, Math.min(1, (x - 365) / 67));
      const dx = -32 * top + (knee * 18 - 15 * trailing) * (1 - top);
      const dy = (76 + (x - 389) * 0.63) * top + (1 - top) * (48 - 25 * knee);
      return [
        x + bend * dx + wind * trailing * 5,
        y + bend * dy + wind * 10 * trailing,
      ].join(" ");
    });
    ink(ctx, path, color, edge, w);
  }
  cloth(
    "M360 248L411 246L438 287L430 437Q389 392 339 432Q307 421 286 442L250 427L263 413Q243 376 213 393Q246 329 326 312Q352 279 360 248Z",
    black,
    black,
    1.5,
  );
  cloth(
    "M372 255Q337 300 324 310Q248 316 213 393Q254 354 286 389L263 413L296 403L341 339Z",
    "#353349",
    black,
  );
  cloth(
    "M327 311Q291 311 270 343L304 336L250 370L303 354L297 375L329 329Z",
    deep,
  );
  cloth(
    "M213 392Q230 354 279 331L262 348L275 343L249 365L265 359L256 368L233 375Z",
    "#65678d",
  );
  cloth("M213 393Q230 368 253 350Q287 304 352 308", null, moon, 1.1);
  cloth(
    "M378 245L416 252L438 294L430 435L417 428Q390 405 363 416L355 427L333 428L337 422L290 441L319 405L273 430L285 388L257 366Q295 335 326 342Q351 319 378 245Z",
    "#4a4243",
    black,
    1.35,
  );
  cloth(
    "M379 260Q337 335 295 346L324 342L276 383L291 393L274 432L311 406L348 352L333 381L367 315L333 344Z",
    "#242332",
  );
  cloth(
    "M405 254L365 335L323 399L340 370L291 441L313 431L349 399L338 418L386 328L354 399L410 284Z",
    deep,
  );
  cloth(
    "M423 276L430 313L413 350L422 348L417 427L430 436L439 302ZM399 310L389 348L421 356L374 392L407 355L382 364Z",
    "#272432",
  );
  cloth("M363 414Q398 354 411 281L401 337L391 378L384 386L381 403Z", "#524545");
  cloth("M366 414L397 352L417 345L430 341L417 430Q392 410 366 414Z", light);
  cloth(
    "M333 427L346 401L364 400L354 426L333 428ZM392 326L433 337L428 352L388 342Z",
    leather,
    black,
    1.2,
  );
  cloth(
    "M345 415L349 414L349 419L345 421ZM397 334L400 334L400 338L397 338ZM422 340L425 341L424 345L421 344Z",
    gold,
    black,
    1,
  );
  cloth(
    "M350 403L362 401L352 426L339 428M391 342L428 352L432 339",
    null,
    "#c8894b",
    1.1,
  );
  cloth(
    "M315 425L334 406L325 417L343 406L340 410ZM283 385L312 355L299 370L312 366ZM405 379L415 359L411 373L414 372L401 396Z",
    "#c59b7233",
  );
  cloth(
    "M429 355L425 399L423 382L417 422L415 413L409 414L420 372L419 383Z",
    light,
  );
  cloth(
    "M312 325L278 344L281 339ZM251 368L232 376L249 362L246 367Z",
    "#a9afe653",
  );
  cloth(
    "M361 413L391 344M372 290L330 341L288 352M327 380L383 278M406 328L421 280",
    null,
    black,
    1.05,
  );
  cloth(
    "M438 294L434 366L430 436M429 360L417 427L403 421M432 329L435 350",
    null,
    gold,
    1.5,
  );
}

function torso(ctx, dip, time, flare) {
  const p = (d, color, edge, w) => ink(ctx, d, color, edge, w);
  p(
    "M395 165L371 180L368 211L354 237L359 244L350 253L342 282L365 267L379 220Z",
    deep,
    black,
    1.5,
  );
  p(
    "M371 185L371 205L354 238L367 229L358 241L369 238L350 254L368 249L386 218Z",
    black,
  );
  p(
    "M390 162L382 168L371 179L375 194L360 212L367 214L363 229",
    null,
    moon,
    1.25,
  );
  profile(ctx, time, dip);
  p(
    "M381 158Q407 139 448 164L438 175L432 210L415 235L427 278L398 266L366 255L373 231L370 195L391 167Z",
    "#383239",
    black,
    1.6,
  );
  p(
    "M381 157L393 168L377 180L381 201L368 219L379 237L371 234L378 249L416 258L412 236L424 179L434 177L423 151Q404 148 381 157Z",
    black,
  );
  p("M386 155L395 159L405 156L393 164L416 157L435 170L428 157L415 151Z", slate);
  p("M427 155L448 164L437 176L431 160Z", deep);
  p(
    "M389 172Q409 161 436 178L424 206L414 219L383 235Q389 216 399 202L374 212L360 211Q370 204 376 182Z",
    "#484147",
    black,
    1.35,
  );
  p(
    "M383 174L371 180L375 197L365 210L378 205L383 186L406 168ZM412 180L377 213L397 203L382 237L408 213L421 181Z",
    deep,
  );
  p(
    "M404 205L393 226L416 208L410 194ZM389 173Q401 165 419 171L398 171L380 197Z",
    "#6c5952",
  );
  cubic(
    ctx,
    moon,
    [360, 212, 0],
    [369, 206, 2],
    [379, 177, 2.8],
    [398, 169, 0],
  );
  cubic(
    ctx,
    gold,
    [377, 158, 0],
    [402, 145, 2.5],
    [428, 152, 1.4],
    [449, 164, 0.9],
  );
  p("M448 164L439 175L445 183M423 171L441 179L445 199", null, gold, 1.3);
  p("M363 245L415 249L417 258L361 256Z", "#382b2c", black, 1.5);
  p("M385 246L382 256M391 248L389 257", null, "#89634e", 2);
  p("M402 247L409 248L407 258L400 257ZM402 252L406 252", null, "#cc924e", 1.4);
  p(
    "M392 252Q357 269 320 292L341 285L328 305L365 272L394 256Z",
    "#44393c",
    black,
    1.15,
  );
  p("M337 287L350 277L384 261L362 274Z", "#776055");
  p("M415 254L420 254L430 282L423 280Z", flare);
}

function sleeve(ctx, light) {
  const p = (d, color, edge, w) => ink(ctx, d, color, edge, w);
  p(
    "M413 199Q420 178 432 180Q443 181 445 207L451 229L446 239L454 254L451 262L456 267L427 291L412 281L416 270L411 264L417 250L414 241L419 223Z",
    "#464047",
    black,
    1.6,
  );
  p(
    "M432 181Q410 188 414 208L418 225L414 242L427 216L422 218L438 186Z",
    "#2e2b37",
  );
  p(
    "M439 202L439 218L450 231L443 228L431 244L441 238L450 252L442 249L425 268L438 264L418 283L412 278L418 260L427 251L419 250L429 248L435 251L445 254L439 246L428 250Z",
    "#26232f",
  );
  p(
    "M435 184Q444 194 445 204L452 233L444 228L434 244L442 241L453 251L445 248L442 256L422 274L450 263L454 259L443 237L447 236Z",
    light,
  );
  p(
    "M416 208Q420 188 433 183M421 247Q423 224 434 202M427 267L440 254L451 257",
    null,
    "#201b26",
    1,
  );
  cubic(
    ctx,
    gold,
    [424, 182, 0],
    [441, 170, 2],
    [444, 211, 2.5],
    [452, 232, 1],
  );
  p(
    "M451 229L446 237L454 254L442 248M452 255L451 263L455 268",
    null,
    gold,
    1.1,
  );
  p(
    "M422 286Q432 271 451 267L457 271L455 277L459 286L433 297L427 295Z",
    "#d8af8a",
    black,
    1.4,
  );
  p(
    "M426 282L437 275L431 284L437 284L450 272L447 279L439 284L443 286L428 295Z",
    "#a07865",
  );
  p("M449 269L453 272L454 280L459 286L450 283L442 286Z", "#ffdb99");
  p("M430 297Q447 281 458 286L454 291Z", deep, black, 1.1);
}

function fingers(ctx, open) {
  const p = (d, color, edge, w) => ink(ctx, d, color, edge, w);
  ctx.save();
  ctx.translate(455, 318);
  ctx.rotate(open * 0.38);
  ctx.translate(-455, -318);
  p(
    "M445 315L449 320L449 328Q448 336 452 333Q454 337 456 333Q458 335 460 332Q463 333 464 330L467 323L460 312L455 308",
    "#e9a370",
    "#421f25",
    0.85,
  );
  p(
    "M449 321L451 328L456 326L457 331L459 326L461 330L464 325L462 332L457 334L450 333Z",
    "#b36745",
  );
  p(
    "M452 333L454 329L453 324M456 333L458 328L457 324M460 332L462 327L461 323",
    null,
    "#5f342b",
    0.85,
  );
  p("M457 310L466 322L465 327L463 323ZM448 315L457 319L452 319Z", "#ffca81");
  ctx.restore();
}

export function figure(ctx, { time, glow, lower, release }, drawLamp) {
  const dip = lower * (1 - release);
  const breath = (1 - dip) * 1.35 * Math.sin(2 * time);
  const wind = Math.sin(time * 2.7) + 0.5 * Math.sin(time * 3.8);
  const tilt = 0.86 * dip,
    c = Math.cos(tilt),
    s = Math.sin(tilt);
  const hipX = 390 - 46 * dip,
    hipY = 280 + 76 * dip + breath;
  const shoulderX = hipX + 36 * c + 87 * s;
  const shoulderY = hipY + 36 * s - 87 * c;
  const x = 455 + 30 * lower + Math.sin(time * 1.9) * 2 * (1 - lower);
  const y = 330 + 117 * lower + breath * (1 - lower);
  const dx = x - shoulderX - release * 70;
  const dy = y - shoulderY - release * 107 - Math.sin(release * Math.PI) * 19;
  const light = `rgba(255,163,63,${glow * 0.16})`;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  boots(ctx, dip);
  tails(ctx, dip, wind, light);
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(tilt);
  ctx.translate(-390, -280);
  torso(ctx, dip, time, light);
  ctx.restore();
  function reach() {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(Math.atan2(dy, dx) - Math.atan2(137, 29));
    const length = Math.hypot(dx, dy) / Math.hypot(29, 137);
    ctx.scale(1, length);
    ctx.transform(1, 0, ((length - 1) * 29) / 137, 1, 0, 0);
    ctx.translate(-426, -193);
  }
  reach();
  ink(
    ctx,
    "M434 286L450 282L457 307L466 321L458 326L450 329L446 319L433 292Z",
    "#efaa73",
    black,
    1.2,
  );
  ink(ctx, "M434 289L450 285L452 292L440 296L449 320Z", "#995644");
  ink(ctx, "M452 293L457 307L461 314L450 303Z", "#ffc479");
  sleeve(ctx, light);
  ink(
    ctx,
    "M442 280L452 274L449 278L456 277L449 282L436 286ZM450 295L458 311L449 306Z",
    light,
  );
  ctx.restore();
  ctx.restore();
  drawLamp(x, y);
  reach();
  fingers(ctx, Math.min(1, release * 6));
  ctx.restore();
}
