async function expandLink(url) {
  if (
    url.username ||
    url.password ||
    url.hostname === "localhost" ||
    url.hostname.endsWith(".local") ||
    !url.hostname.includes(".") ||
    /^\d+(\.\d+){3}$/.test(url.hostname)
  )
    throw Error("Unsupported destination");
  const response = await fetch(url.href, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    redirect: "follow",
    headers: { Range: "bytes=0-0" },
    signal: AbortSignal.timeout(9000),
  });
  await response.body?.cancel();
  const final = parseLink(response.url);
  if (!final || (!response.ok && !response.redirected))
    throw Error("Expansion unavailable");
  return {
    final,
    httpStatus: response.ok ? null : response.status,
    hops: response.redirected ? null : 0,
  };
}
