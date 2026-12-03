(function(){'use strict';var b=document.querySelector('.burger'),n=document.querySelector('.links');
if(b&&n){b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o?'true':'false')});
n.addEventListener('click',function(e){if(e.target.tagName==='A'){n.classList.remove('open');b.setAttribute('aria-expanded','false')}})}
var t=document.querySelectorAll('.reveal');if(!t.length)return;
if(!('IntersectionObserver' in window)){t.forEach(function(e){e.classList.add('in')});return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.1,rootMargin:'0px 0px -40px'});
t.forEach(function(e){io.observe(e)})})();

(function(){var f=document.getElementById('pfFloat'),b=f&&f.querySelector('.pf-float-close');
if(f&&b)b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();f.classList.add('hidden')})})();
