(function () {
  "use strict";

  // Mobile nav toggle
  var navToggle = document.getElementById("navToggle");
  var mainNav = document.getElementById("mainNav");

  if (navToggle && mainNav) {
    navToggle.addEventListener("click", function () {
      var isOpen = mainNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    mainNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        mainNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Reveal project cards + animate bars on scroll into view
  var cards = document.querySelectorAll(".project-card");

  if ("IntersectionObserver" in window && cards.length) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2, rootMargin: "0px 0px -40px 0px" }
    );

    cards.forEach(function (card) {
      observer.observe(card);
    });
  } else {
    cards.forEach(function (card) {
      card.classList.add("in-view");
    });
  }

  // Mobile project carousels: build dots + track current slide
  var carousels = document.querySelectorAll("[data-carousel]");

  carousels.forEach(function (carousel) {
    var track = carousel.querySelector("[data-track]");
    var indicator = carousel.querySelector("[data-indicator]");
    if (!track || !indicator) return;

    var slides = track.querySelectorAll(".project-card");
    var dotsWrap = indicator.querySelector("[data-dots]");
    var currentEl = indicator.querySelector("[data-current]");
    var totalEl = indicator.querySelector("[data-total]");
    var prevBtn = indicator.querySelector("[data-prev]");
    var nextBtn = indicator.querySelector("[data-next]");
    var currentIndex = 0;

    totalEl.textContent = slides.length;

    function goTo(index) {
      index = Math.max(0, Math.min(slides.length - 1, index));
      slides[index].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }

    function setActive(idx) {
      currentIndex = idx;
      currentEl.textContent = idx + 1;
      dots.forEach(function (dot, di) {
        dot.classList.toggle("active", di === idx);
      });
      if (prevBtn) prevBtn.disabled = idx === 0;
      if (nextBtn) nextBtn.disabled = idx === slides.length - 1;
    }

    var dots = [];
    slides.forEach(function (slide, i) {
      var dot = document.createElement("button");
      dot.type = "button";
      dot.className = "carousel-dot" + (i === 0 ? " active" : "");
      dot.setAttribute("aria-label", (i + 1) + " / " + slides.length);
      dot.addEventListener("click", function () {
        goTo(i);
      });
      dotsWrap.appendChild(dot);
      dots.push(dot);
    });

    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        goTo(currentIndex - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        goTo(currentIndex + 1);
      });
    }
    setActive(0);

    if ("IntersectionObserver" in window) {
      var slideObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
              var idx = Array.prototype.indexOf.call(slides, entry.target);
              if (idx > -1) {
                setActive(idx);
              }
            }
          });
        },
        { root: track, threshold: [0.6] }
      );
      slides.forEach(function (slide) {
        slideObserver.observe(slide);
      });
    }
  });
})();
