import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

export function useMPATransitions() {
  const [isTransitioning, setIsTransitioning] = useState(true) // Force true for testing
  const [transitionDirection, setTransitionDirection] = useState<'leave' | 'enter'>('enter') // Force enter for testing
  const navigate = useNavigate()

  // Check if animations are disabled
  const isAnimationsDisabled = () => {
    const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isDisabled = localStorage.getItem('bsw.animations') === 'off'
    return isReducedMotion || isDisabled
  }

  // Navigate with transition
  const navigateWithTransition = useCallback((path: string) => {
    if (isTransitioning || isAnimationsDisabled()) {
      navigate(path)
      return
    }

    setTransitionDirection('leave')
    setIsTransitioning(true)

    // Navigate after transition
    setTimeout(() => {
      navigate(path)
    }, 300)
  }, [isTransitioning, navigate])

  // Run enter animation on page load
  useEffect(() => {
    if (isAnimationsDisabled()) {
      return
    }

    // Force enter animation for testing
    setTransitionDirection('enter')
    setIsTransitioning(true)

    const timer = setTimeout(() => {
      setIsTransitioning(false)
    }, 2000) // Longer for testing

    return () => clearTimeout(timer)
  }, [])

  // Handle transition end
  const handleTransitionEnd = useCallback(() => {
    setIsTransitioning(false)
  }, [])

  return {
    isTransitioning,
    transitionDirection,
    navigateWithTransition,
    handleTransitionEnd
  }
}
