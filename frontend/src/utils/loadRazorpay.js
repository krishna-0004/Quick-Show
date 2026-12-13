let razorpayPromise = null;

export function loadRazorpay() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window unavailable"));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (!razorpayPromise) {
    razorpayPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      );
      if (existing) {
        existing.addEventListener("load", () => resolve(window.Razorpay));
        existing.addEventListener("error", () => {
          razorpayPromise = null;
          reject(new Error("Failed to load Razorpay SDK"));
        });
        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else {
          razorpayPromise = null;
          reject(new Error("Razorpay SDK unavailable after load"));
        }
      };
      script.onerror = () => {
        razorpayPromise = null;
        reject(new Error("Failed to load Razorpay SDK"));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayPromise;
}
