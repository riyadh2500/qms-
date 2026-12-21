// Mouse Interactive Animation for Hero Section
(function() {
  const heroSection = document.querySelector('.hero');
  const iframe = document.querySelector('.hero-media iframe');
  
  if (!heroSection || !iframe) return;
  
  let mouseX = 0, mouseY = 0;
  let currentX = 0, currentY = 0;
  
  heroSection.addEventListener('mousemove', (e) => {
    const rect = heroSection.getBoundingClientRect();
    // Normalize mouse position to -1 to 1 range
    mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  });
  
  function animate() {
    // Smooth lerp animation
    currentX += (mouseX - currentX) * 0.05;
    currentY += (mouseY - currentY) * 0.05;
    
    // Apply 3D rotation based on mouse position
    const rotateX = currentY * 15; // Max 15 degrees tilt
    const rotateY = currentX * -15;
    
    if (iframe) {
      iframe.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.02)`;
    }
    
    requestAnimationFrame(animate);
  }
  
  animate();
  
  // Reset on mouse leave
  heroSection.addEventListener('mouseleave', () => {
    mouseX = 0;
    mouseY = 0;
  });
  
  console.log('✨ Mouse interactive animation loaded');
})();
