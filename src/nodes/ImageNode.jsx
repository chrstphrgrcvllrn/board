import { useEffect, useState } from 'react'
import { NodeResizer, useReactFlow } from '@xyflow/react'
import { getImage, newImageId, putImage } from '../imageStore.js'

export default function ImageNode({ id, data, selected }) {
  const { updateNodeData } = useReactFlow()
  const [url, setUrl] = useState(null)

  useEffect(() => {
    let revoke
    let cancelled = false
    ;(async () => {
      if (data.imgId) {
        const blob = await getImage(data.imgId)
        if (blob && !cancelled) setUrl((revoke = URL.createObjectURL(blob)))
      } else if (data.src) {
        // migrate an older inline image out of localStorage into IndexedDB
        const blob = await (await fetch(data.src)).blob()
        const imgId = newImageId()
        await putImage(imgId, blob)
        if (!cancelled) updateNodeData(id, { imgId, src: undefined })
      }
    })()
    return () => {
      cancelled = true
      if (revoke) URL.revokeObjectURL(revoke)
    }
  }, [data.imgId, data.src, id, updateNodeData])

  return (
    <div className="image-node">
      <NodeResizer isVisible={selected} minWidth={40} minHeight={40} keepAspectRatio />
      {url && <img src={url} alt="" draggable={false} />}
    </div>
  )
}
