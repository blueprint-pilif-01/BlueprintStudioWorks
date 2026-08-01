import { gsap } from "gsap"

import {

  commitLogoLayoutToReact,

  HERO_STATE,

  patchLogoLayoutAnim,

  PORTFOLIO_STATE,

  PROCESS_STATE,

  type LogoLayoutSnapshot,

} from "@/components/hero/logo-layout-context"

import { isLightDockedRoute, isProcessRoute } from "@/lib/process-like-routes"



const MORPH_DURATION = 1.15

const GRID_DURATION = 0.82

const WHITE_TO_PROCESS_DURATION = 0.9

const COLOR_TO_HERO_DURATION = 0.78

const WHITE_TO_PROCESS_AT = 0.14

const COLOR_TO_HERO_AT = 0.56

const NAVIGATE_PROCESS_AT = 0.1

const NAVIGATE_HOME_AT = 0.15



type BlueprintTransitionOptions = {

  direction: "to-process" | "to-hero"

  destination: string

  snapshotRef: { current: LogoLayoutSnapshot }

  onSync: (patch: Partial<LogoLayoutSnapshot>) => void

  onNavigate: () => void

}



function createAnimProxy(snapshotRef: BlueprintTransitionOptions["snapshotRef"]) {

  return {

    morphT: snapshotRef.current.morphT,

    gridProgress: snapshotRef.current.gridProgress,

    whiteMix: snapshotRef.current.whiteMix,

    blackMix: snapshotRef.current.blackMix,

  }

}



function bindAnimSync(anim: ReturnType<typeof createAnimProxy>) {

  return () => {

    patchLogoLayoutAnim({

      morphT: anim.morphT,

      gridProgress: anim.gridProgress,

      whiteMix: anim.whiteMix,

      blackMix: anim.blackMix,

    })

  }

}



/** Home ↔ process — logo morph, blue blueprint reveal, white logo. */

export function blueprintTransition({

  direction,

  destination,

  snapshotRef,

  onSync,

  onNavigate,

}: BlueprintTransitionOptions) {

  const tl = gsap.timeline({ onComplete: commitLogoLayoutToReact })

  const anim = createAnimProxy(snapshotRef)

  const sync = bindAnimSync(anim)

  const toProcess = direction === "to-process"

  const toLightDocked = toProcess && isLightDockedRoute(destination)



  if (toProcess) {

    onSync({

      mode: "process",

      morphDirection: "to-process",

    })



    tl.to(

      anim,

      { morphT: 1, duration: MORPH_DURATION, ease: "none", onUpdate: sync },

      0

    )



    if (!toLightDocked) {

      tl.to(

        anim,

        {

          gridProgress: 1,

          duration: GRID_DURATION,

          ease: "power2.out",

          onUpdate: sync,

        },

        0

      )

      tl.to(

        anim,

        {

          whiteMix: 1,

          blackMix: 0,

          duration: WHITE_TO_PROCESS_DURATION,

          ease: "power2.out",

          onUpdate: sync,

        },

        WHITE_TO_PROCESS_AT

      )

    } else {

      tl.to(

        anim,

        {

          blackMix: 1,

          duration: WHITE_TO_PROCESS_DURATION,

          ease: "power2.out",

          onUpdate: sync,

        },

        WHITE_TO_PROCESS_AT

      )

    }



    tl.call(onNavigate, undefined, NAVIGATE_PROCESS_AT)

    tl.call(

      () =>

        onSync(

          toLightDocked

            ? { ...PORTFOLIO_STATE, morphDirection: "idle" }

            : { morphDirection: "idle" }

        ),

      undefined,

      MORPH_DURATION

    )

  } else {

    onSync({ morphDirection: "to-hero" })



    tl.to(

      anim,

      { morphT: 0, duration: MORPH_DURATION, ease: "none", onUpdate: sync },

      0

    )

    tl.to(

      anim,

      {

        gridProgress: 0,

        duration: GRID_DURATION,

        ease: "power2.out",

        onUpdate: sync,

      },

      0

    )

    tl.to(

      anim,

      {

        whiteMix: 0,

        blackMix: 0,

        duration: COLOR_TO_HERO_DURATION,

        ease: "power2.out",

        onUpdate: sync,

      },

      COLOR_TO_HERO_AT

    )



    tl.call(onNavigate, undefined, NAVIGATE_HOME_AT)

    tl.call(() => onSync({ ...HERO_STATE, morphDirection: "idle" }), undefined, MORPH_DURATION)

  }



  return tl

}



export function snapLogoLayout(

  onSync: BlueprintTransitionOptions["onSync"],

  pathname: string

) {

  if (isProcessRoute(pathname)) {

    onSync(PROCESS_STATE)

    return

  }

  if (isLightDockedRoute(pathname)) {

    onSync(PORTFOLIO_STATE)

    return

  }

  onSync(HERO_STATE)

}



export { HERO_STATE, PROCESS_STATE }

