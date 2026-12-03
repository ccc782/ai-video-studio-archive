'use strict';
const Amaz = effect.Amaz;
const cv = Amaz.JSWrapCV;

const SCRIPT_NAME = 'limi_matting';

const EPS = 1e-5;

function mod(n, m) {
  return ((n % m) + m) % m;
}

class limi_matting {
  constructor() {
    this.name = SCRIPT_NAME;
  }

  /** onEnable is called when the script component is enabled. */
  onEnable() {
    // console.log(this.name, 'onEnable()');
  }

  /** onDisable is called when the script component is disabled. */
  onDisable() {
    // console.log(this.name, 'onDisable()');
  }

  createCustomMeshPoint(w, h) {
    // const time1 = new Date().getTime()
    let customMesh = new Amaz.Mesh()
    let customSubMesh = new Amaz.SubMesh()
    customSubMesh.primitive = Amaz.Primitive.TRIANGLES

    let pos = new Amaz.VertexAttribDesc()
    pos.semantic = Amaz.VertexAttribType.POSITION
    let uv = new Amaz.VertexAttribDesc()
    uv.semantic = Amaz.VertexAttribType.TEXCOORD0
    let vads = new Amaz.Vector()
    vads.pushBack(pos)
    vads.pushBack(uv)
    customMesh.vertexAttribs = vads

    let fv = new Amaz.FloatVector()

    let indices = new Amaz.UInt16Vector()
    let result = Amaz.AmazingManager.getSingleton('Algorithm').getAEAlgorithmResult()
    let graphName = this.entity.scene.getEffectName();
    if (graphName === '') {
        graphName = 'AE2Effect_20251029221310044';
    }
    let algoNodeName = 'matting_0';
    if (this.effect_lua.properties.has('algoSlot') && this.effect_lua.properties.get('algoSlot') === 1) {
      algoNodeName = 'matting_1';
    }
    const res = result.getAlgorithmInfo(graphName, algoNodeName, 'matting');

    let ratio = w / h
    w = 1080;
    let size = (this.coreWidth) / w

    let startY = this.startY
    let endY = this.endY

    if (res) {
      const rect = res.get('resultRect')
      if (Math.abs(rect.width) > EPS && Math.abs(rect.height) > EPS) {
        let bgMask = res.get('bg_mask').image;
        let mat = cv.Mat(bgMask);
        let min_w_h = Math.min(mat.cols, mat.rows)
        let scale = 128 / min_w_h
        cv.resize(mat, mat, [mat.cols * scale, mat.rows * scale])
        if (this.dis >= 1) {
          cv.copyMakeBorder(mat, mat, 30, 30, 30, 30, 0, [0]);
          let elem = cv.getStructuringElement(2, [this.dis, this.dis]);
          cv.dilate(mat, mat, elem);
        }
        let imageHeight = mat.rows
        let imageWidth = mat.cols
        let contours = new Array();
        cv.findContours(mat, contours, 0, 1);

        if (contours.length > 0) {
          let contour = contours[0];
          let vec2Vec = new Amaz.Vec2Vector();
          Amaz.AmazingUtil.arrayBufferToPrimitiveVector(contour, vec2Vec);
          let num = vec2Vec.size() - 1

          let contoursbuffer = Amaz.AmazingUtil.getArrayBuffer(vec2Vec);
          let contoursArr = new Float32Array(contoursbuffer);
          // console.log(this.name, 'contoursArr ' + contoursArr.length);

          let newContoursArr = new Float32Array((num + 1) * 2 * 4);
          for (let i = 0; i <= num; ++i) {
            if (i == num) {
              const x1 = contoursArr[i * 2 + 0]
              const y1 = contoursArr[i * 2 + 1]
              const x2 = contoursArr[0 * 2 + 0]
              const y2 = contoursArr[0 * 2 + 1]
              newContoursArr[i * 8 + 0] = x1
              newContoursArr[i * 8 + 1] = y1
              newContoursArr[i * 8 + 2] = x1 * 0.75 + x2 * 0.25
              newContoursArr[i * 8 + 3] = y1 * 0.75 + y2 * 0.25
              newContoursArr[i * 8 + 4] = x1 * 0.50 + x2 * 0.50
              newContoursArr[i * 8 + 5] = y1 * 0.50 + y2 * 0.50
              newContoursArr[i * 8 + 6] = x1 * 0.25 + x2 * 0.75
              newContoursArr[i * 8 + 7] = y1 * 0.25 + y2 * 0.75
            }
            else {
              const x1 = contoursArr[i * 2 + 0]
              const y1 = contoursArr[i * 2 + 1]
              const x2 = contoursArr[i * 2 + 2]
              const y2 = contoursArr[i * 2 + 3]
              newContoursArr[i * 8 + 0] = x1
              newContoursArr[i * 8 + 1] = y1
              newContoursArr[i * 8 + 2] = x1 * 0.75 + x2 * 0.25
              newContoursArr[i * 8 + 3] = y1 * 0.75 + y2 * 0.25
              newContoursArr[i * 8 + 4] = x1 * 0.50 + x2 * 0.50
              newContoursArr[i * 8 + 5] = y1 * 0.50 + y2 * 0.50
              newContoursArr[i * 8 + 6] = x1 * 0.25 + x2 * 0.75
              newContoursArr[i * 8 + 7] = y1 * 0.25 + y2 * 0.75
            }
          }
          contoursArr = newContoursArr
          num = num * 4 + 3

          let pointNum = Math.floor(num * (endY - startY) + 0.5)
          let fvArr = new Float32Array(Math.max(pointNum * 5 * 4, 1))
          let indicesArr = new Int16Array(Math.max(pointNum * 6, 1))

          let dis = 1.0
          let numX = 0
          let numY = 0.
          for (let i = -3; i <= 3; ++i) {
            let idx = mod(Math.floor(startY * num + i * dis), num) * 2
            numX = numX + contoursArr[idx]
            numY = numY + contoursArr[idx + 1]
          }

          let scaleX = (this.dis >= 1) ? (imageWidth) / (imageWidth - 60) : 1;
          let scaleY = (this.dis >= 1) ? (imageHeight) / (imageHeight - 60) : 1;
          let totalPtsNum = Math.floor(num * (endY - startY) + 0.5)
          for (let i = 1; i <= totalPtsNum; ++i) {
            let tempFrontIdx = mod(Math.floor(startY * num + (i + 3) * dis), num) * 2
            let tempLastIdx = mod(Math.floor(startY * num + (i - 4) * dis), num) * 2
            numX = numX + contoursArr[tempFrontIdx] - contoursArr[tempLastIdx]
            numY = numY + contoursArr[tempFrontIdx + 1] - contoursArr[tempLastIdx + 1]

            let sucaipoint = [numX / 7 + 0.5, numY / 7 + 0.5]
            let sucaipointX = (sucaipoint[0] / imageWidth - 0.5) * 2 * scaleX
            let sucaipointY = (1.0 - sucaipoint[1] / imageHeight - 0.5) * 2 * scaleY

            let color = 1.0;
            if (i/num < this.featherStart && this.featherStart > 0)
            {
              color = i/num/this.featherStart;
            }
            if ((totalPtsNum-i)/num < this.featherEnd && this.featherEnd > 0)
            {
              color = (totalPtsNum-i)/num/(this.featherEnd);
            }
            let fvIdx = (i - 1) * 20
            fvArr[fvIdx + 0] = sucaipointX + (0.0 - 0.5) * size
            fvArr[fvIdx + 1] = sucaipointY + (1.0 - 0.5) * size * ratio
            fvArr[fvIdx + 2] = color
            fvArr[fvIdx + 3] = 0.0
            fvArr[fvIdx + 4] = 1.0
            fvArr[fvIdx + 5] = sucaipointX + (1.0 - 0.5) * size
            fvArr[fvIdx + 6] = sucaipointY + (1.0 - 0.5) * size * ratio
            fvArr[fvIdx + 7] = color
            fvArr[fvIdx + 8] = 1.0
            fvArr[fvIdx + 9] = 1.0
            fvArr[fvIdx + 10] = sucaipointX + (1.0 - 0.5) * size
            fvArr[fvIdx + 11] = sucaipointY + (0.0 - 0.5) * size * ratio
            fvArr[fvIdx + 12] = color
            fvArr[fvIdx + 13] = 1.0
            fvArr[fvIdx + 14] = 0.0
            fvArr[fvIdx + 15] = sucaipointX + (0.0 - 0.5) * size
            fvArr[fvIdx + 16] = sucaipointY + (0.0 - 0.5) * size * ratio
            fvArr[fvIdx + 17] = color
            fvArr[fvIdx + 18] = 0.0
            fvArr[fvIdx + 19] = 0.0

            let index = (i - 1) * 4
            indicesArr[(i - 1) * 6 + 0] = 0 + index
            indicesArr[(i - 1) * 6 + 1] = 1 + index
            indicesArr[(i - 1) * 6 + 2] = 3 + index
            indicesArr[(i - 1) * 6 + 3] = 1 + index
            indicesArr[(i - 1) * 6 + 4] = 2 + index
            indicesArr[(i - 1) * 6 + 5] = 3 + index
          }

          if (pointNum >= 1) {
            // console.log(this.name, 'fv size ' + fv.size());
            fv.resize(pointNum * 20)
            Amaz.AmazingUtil.arrayBufferToPrimitiveVector(fvArr.buffer, fv);
            indices.resize(pointNum * 6)
            Amaz.AmazingUtil.arrayBufferToPrimitiveVector(indicesArr.buffer, indices);
          }
        }
      }
    }
    customMesh.vertices = fv
    customSubMesh.indices16 = indices
    customSubMesh.mesh = customMesh
    customMesh.addSubMesh(customSubMesh)

    // const time2 = new Date().getTime();
    // console.log(this.name, 'createCustomMesh time ' + (time2 - time1));
    return customMesh
  }

  createCustomMeshLine() {
    // const time1 = new Date().getTime()
    let customMesh = new Amaz.Mesh()
    let customSubMesh = new Amaz.SubMesh()
    customSubMesh.primitive = Amaz.Primitive.TRIANGLES

    let pos = new Amaz.VertexAttribDesc()
    pos.semantic = Amaz.VertexAttribType.POSITION
    let uv = new Amaz.VertexAttribDesc()
    uv.semantic = Amaz.VertexAttribType.TEXCOORD0
    let vads = new Amaz.Vector()
    vads.pushBack(pos)
    vads.pushBack(uv)
    customMesh.vertexAttribs = vads

    let fv = new Amaz.FloatVector()

    let indices = new Amaz.UInt16Vector()
    let result = Amaz.AmazingManager.getSingleton('Algorithm').getAEAlgorithmResult()
    let graphName = this.entity.scene.getEffectName();
    if (graphName === '') {
        graphName = 'AE2Effect_20251029221310044';
    }
    let algoNodeName = 'matting_0';
    if (this.effect_lua.properties.has('algoSlot') && this.effect_lua.properties.get('algoSlot') === 1) {
      algoNodeName = 'matting_1';
    }
    const res = result.getAlgorithmInfo(graphName, algoNodeName, 'matting');

    let w = 1080;

    let startY = this.startY
    let endY = this.endY

    if (res) {
      const rect = res.get('resultRect')
      if (Math.abs(rect.width) > EPS && Math.abs(rect.height) > EPS) {
        let bgMask = res.get('bg_mask').image;
        let mat = cv.Mat(bgMask);
        let mat_buf = cv.Mat()
        let min_w_h = Math.min(mat.cols, mat.rows)
        let scale = 128 / min_w_h
        cv.resize(mat, mat, [mat.cols * scale, mat.rows * scale])
        if (this.dis >= 1) {
          cv.copyMakeBorder(mat, mat, 30, 30, 30, 30, 0, [0]);
          let elem = cv.getStructuringElement(2, [this.dis, this.dis]);
          cv.dilate(mat, mat, elem);
        }

        let imageHeight = mat.rows
        let imageWidth = mat.cols
        let contours = new Array();
        cv.findContours(mat, contours, 0, 1);

        if (contours.length > 0) {
          let contour = contours[0];
          let vec2Vec = new Amaz.Vec2Vector();
          Amaz.AmazingUtil.arrayBufferToPrimitiveVector(contour, vec2Vec);
          let num = vec2Vec.size() - 1

          let contoursbuffer = Amaz.AmazingUtil.getArrayBuffer(vec2Vec);
          let contoursArr2 = new Float32Array(contoursbuffer);
          let contoursArr = new Float32Array(contoursbuffer);

          let coreWidth = (this.dis >= 1) ? this.coreWidth / w * (imageWidth - 60) / 2 : this.coreWidth / w * imageWidth / 2;
          // console.log(this.name, 'contoursArr ' + contoursArr.length);

          for (let i = 0; i < num; i++) {
            let sumX = 0.;
            let sumY = 0.;
            for (let j = -3; j <= 3; j++) {
              sumX = sumX + contoursArr2[((i + j + num) % num) * 2 + 0]
              sumY = sumY + contoursArr2[((i + j + num) % num) * 2 + 1]
            }
            contoursArr[i * 2 + 0] = sumX / 7.
            contoursArr[i * 2 + 1] = sumY / 7.
          }

          let contoursLen = new Float32Array(num)
          let contoursLenSum = 0.
          for (let i = 0; i < num; i++) {
            if (i == num - 1) {
              let x1 = contoursArr[i * 2 + 0]
              let y1 = contoursArr[i * 2 + 1]
              let x2 = contoursArr[0 * 2 + 0]
              let y2 = contoursArr[0 * 2 + 1]
              contoursLen[i] = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))
            }
            else {
              let x1 = contoursArr[i * 2 + 0]
              let y1 = contoursArr[i * 2 + 1]
              let x2 = contoursArr[(i + 1) * 2 + 0]
              let y2 = contoursArr[(i + 1) * 2 + 1]
              contoursLen[i] = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))
            }
            contoursLenSum = contoursLenSum + contoursLen[i]
          }
          // console.log(this.name, "contour_length_sum=" + contoursLenSum)

          if (startY >= 0. && startY <= 1. && endY >= 0. && endY <= 1.) {
            let startIndex = -1
            let endIndex = -1
            let startLen = Math.max(startY * contoursLenSum - 1e-10, 0.)
            let endLen = Math.max(endY * contoursLenSum - 1e-10, 0.)
            let currLenSum = 0.
            let newContoursArr = new Float32Array((num + 2) * 2);
            let newNum = 0
            for (let i = 0; i < num; i++) {
              let nextLenSum = currLenSum + contoursLen[i]
              newContoursArr[newNum * 2 + 0] = contoursArr[i * 2 + 0]
              newContoursArr[newNum * 2 + 1] = contoursArr[i * 2 + 1]
              newNum = newNum + 1

              if (startLen < endLen) {
                if (startLen >= currLenSum && startLen < nextLenSum) {
                  let offset = (startLen - currLenSum) / contoursLen[i]
                  newContoursArr[newNum * 2 + 0] = contoursArr[i * 2 + 0] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 0] * offset
                  newContoursArr[newNum * 2 + 1] = contoursArr[i * 2 + 1] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 1] * offset
                  startIndex = newNum
                  newNum = newNum + 1
                }
                if (endLen >= currLenSum && endLen < nextLenSum) {
                  let offset = (endLen - currLenSum) / contoursLen[i]
                  newContoursArr[newNum * 2 + 0] = contoursArr[i * 2 + 0] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 0] * offset
                  newContoursArr[newNum * 2 + 1] = contoursArr[i * 2 + 1] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 1] * offset
                  endIndex = newNum
                  newNum = newNum + 1
                }
              }
              else {
                if (endLen >= currLenSum && endLen < nextLenSum) {
                  let offset = (endLen - currLenSum) / contoursLen[i]
                  newContoursArr[newNum * 2 + 0] = contoursArr[i * 2 + 0] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 0] * offset
                  newContoursArr[newNum * 2 + 1] = contoursArr[i * 2 + 1] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 1] * offset
                  endIndex = newNum
                  newNum = newNum + 1
                }
                if (startLen >= currLenSum && startLen < nextLenSum) {
                  let offset = (startLen - currLenSum) / contoursLen[i]
                  newContoursArr[newNum * 2 + 0] = contoursArr[i * 2 + 0] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 0] * offset
                  newContoursArr[newNum * 2 + 1] = contoursArr[i * 2 + 1] * (1 - offset) + contoursArr[((i + 1) % num) * 2 + 1] * offset
                  startIndex = newNum
                  newNum = newNum + 1
                }
              }

              currLenSum = nextLenSum
            }
            // console.log(this.name, "srcNum="+num+" newNum="+newNum+" startIndex="+startIndex+" endIndex="+endIndex)

            let currIndex = startIndex
            let stopIndex = (endIndex + 1) % newNum
            let pointNum = 0
            while (currIndex != stopIndex) {
              pointNum = pointNum + 1
              currIndex = (currIndex + 1) % newNum
            }
            // console.log(this.name, "pointNum="+pointNum)

            if (pointNum > 1) {
              let fvArr = new Float32Array(pointNum * 2 * 5)
              let indicesArr = new Int16Array((pointNum - 1) * 2 * 3)

              currIndex = startIndex
              let dx1 = newContoursArr[currIndex * 2 + 0] - newContoursArr[((currIndex - 1 + newNum) % newNum) * 2 + 0]
              let dy1 = newContoursArr[currIndex * 2 + 1] - newContoursArr[((currIndex - 1 + newNum) % newNum) * 2 + 1]
              let dx = newContoursArr[((currIndex + 1) % newNum) * 2 + 0] - newContoursArr[currIndex * 2 + 0]
              let dy = newContoursArr[((currIndex + 1) % newNum) * 2 + 1] - newContoursArr[currIndex * 2 + 1]
              let len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1) + 1e-5
              let len = Math.sqrt(dx * dx + dy * dy) + 1e-5
              dx1 = dx1 / len1
              dy1 = dy1 / len1
              dx = dx / len
              dy = dy / len
              let dot = dx1 * dx + dy1 * dy
              let dx2 = (dx1 + dx) / (1 + dot)
              let dy2 = (dy1 + dy) / (1 + dot)

              let vertexIndex = 0
              let indiceIndex = 0
              let scaleX = (this.dis >= 1) ? (imageWidth) / (imageWidth - 60) : 1;
              let scaleY = (this.dis >= 1) ? (imageHeight) / (imageHeight - 60) : 1;
              fvArr[vertexIndex * 5 + 0] = ((newContoursArr[currIndex * 2 + 0] - dy2 * coreWidth) / (imageWidth - 1.) - 0.5) * 2. * scaleX
              fvArr[vertexIndex * 5 + 1] = ((newContoursArr[currIndex * 2 + 1] + dx2 * coreWidth) / (imageHeight - 1.) - 0.5) * (-2.) * scaleY
              fvArr[vertexIndex * 5 + 2] = this.featherStart > 0 ? 0 : 1
              fvArr[vertexIndex * 5 + 3] = -1.
              fvArr[vertexIndex * 5 + 4] = -1.
              vertexIndex = vertexIndex + 1
              fvArr[vertexIndex * 5 + 0] = ((newContoursArr[currIndex * 2 + 0] + dy2 * coreWidth) / (imageWidth - 1.) - 0.5) * 2. * scaleX
              fvArr[vertexIndex * 5 + 1] = ((newContoursArr[currIndex * 2 + 1] - dx2 * coreWidth) / (imageHeight - 1.) - 0.5) * (-2.) * scaleY
              fvArr[vertexIndex * 5 + 2] = this.featherStart > 0 ? 0 : 1
              fvArr[vertexIndex * 5 + 3] = 1.
              fvArr[vertexIndex * 5 + 4] = 1.
              vertexIndex = vertexIndex + 1
              dx1 = dx
              dy1 = dy

              let idx = 0
              let totalPtsNum = (stopIndex - currIndex + newNum) % newNum
              for (currIndex = (currIndex + 1) % newNum; currIndex != stopIndex; currIndex = (currIndex + 1) % newNum) {
                dx = newContoursArr[((currIndex + 1) % newNum) * 2 + 0] - newContoursArr[currIndex * 2 + 0]
                dy = newContoursArr[((currIndex + 1) % newNum) * 2 + 1] - newContoursArr[currIndex * 2 + 1]
                len = Math.sqrt(dx * dx + dy * dy) + 1e-5
                dx = dx / len
                dy = dy / len
                dot = dx1 * dx + dy1 * dy
                dx2 = (dx1 + dx) / (1 + dot)
                dy2 = (dy1 + dy) / (1 + dot)

                let color = 1.0;
                if (idx/newNum < this.featherStart && this.featherStart > 0)
                {
                  color = idx/newNum/this.featherStart;
                }
                if ((totalPtsNum-idx)/newNum < this.featherEnd && this.featherEnd > 0)
                {
                  color = (totalPtsNum-idx)/newNum/(this.featherEnd);
                }
                idx++

                fvArr[vertexIndex * 5 + 0] = ((newContoursArr[currIndex * 2 + 0] - dy2 * coreWidth) / (imageWidth - 1.) - 0.5) * 2. * scaleX
                fvArr[vertexIndex * 5 + 1] = ((newContoursArr[currIndex * 2 + 1] + dx2 * coreWidth) / (imageHeight - 1.) - 0.5) * (-2.) * scaleY
                fvArr[vertexIndex * 5 + 2] = color
                fvArr[vertexIndex * 5 + 3] = -1.
                fvArr[vertexIndex * 5 + 4] = -1.
                vertexIndex = vertexIndex + 1
                fvArr[vertexIndex * 5 + 0] = ((newContoursArr[currIndex * 2 + 0] + dy2 * coreWidth) / (imageWidth - 1.) - 0.5) * 2. * scaleX
                fvArr[vertexIndex * 5 + 1] = ((newContoursArr[currIndex * 2 + 1] - dx2 * coreWidth) / (imageHeight - 1.) - 0.5) * (-2.) * scaleY
                fvArr[vertexIndex * 5 + 2] = color
                fvArr[vertexIndex * 5 + 3] = 1.
                fvArr[vertexIndex * 5 + 4] = 1.
                vertexIndex = vertexIndex + 1
                indicesArr[indiceIndex * 3 + 0] = vertexIndex - 4
                indicesArr[indiceIndex * 3 + 1] = vertexIndex - 3
                indicesArr[indiceIndex * 3 + 2] = vertexIndex - 2
                indiceIndex = indiceIndex + 1
                indicesArr[indiceIndex * 3 + 0] = vertexIndex - 3
                indicesArr[indiceIndex * 3 + 1] = vertexIndex - 2
                indicesArr[indiceIndex * 3 + 2] = vertexIndex - 1
                indiceIndex = indiceIndex + 1

                dx1 = dx
                dy1 = dy
              }
              // console.log(this.name, "vertexIndex="+vertexIndex+" indiceIndex="+indiceIndex)

              fv.resize(pointNum * 2 * 3)
              Amaz.AmazingUtil.arrayBufferToPrimitiveVector(fvArr.buffer, fv);
              indices.resize((pointNum - 1) * 2 * 3)
              Amaz.AmazingUtil.arrayBufferToPrimitiveVector(indicesArr.buffer, indices)
            } // pointNum > 1

          } // startY>=0. && startY<=1. && endY>=0. && endY<=1.
        }
      } // findContourCount != 0

    }
    customMesh.vertices = fv
    customSubMesh.indices16 = indices
    customSubMesh.mesh = customMesh
    customMesh.addSubMesh(customSubMesh)

    // const time2 = new Date().getTime();
    // console.log(this.name, 'createCustomMesh time=' + (time2 - time1));
    return customMesh
  }

  /** onStart is called before the first onUpdate() call. */
  onStart() {
    // console.log(this.name, 'onStart()');
    this.effect_lua = this.entity.getComponent('ScriptComponent')

    this.coreWidth = 5.0
    this.startY = 0.1
    this.endY = 0.9
    this.lineType = 'Line'
    this.dis = 7
    this.featherStart = 0.
    this.featherEnd = 0.1
    this.outputType = 'Mask'

    this.MeshEntity = this.entity.searchEntity("contour_renderer").getComponent("MeshRenderer");
    this.customMesh = this.createCustomMeshLine()

    this.MeshEntity.mesh = this.customMesh
  }

  /** onUpdate is called once every frame. */
  onUpdate(deltaTime) {
    // console.log(this.name, `onUpdate() ${deltaTime}`);

    if (this.effect_lua.properties.has("coreWidth")) {
      this.coreWidth = this.effect_lua.properties.get("coreWidth")
    }

    if (this.effect_lua.properties.has("startY")) {
      this.startY = this.effect_lua.properties.get("startY")
    }

    if (this.effect_lua.properties.has("endY")) {
      this.endY = this.effect_lua.properties.get("endY")
    }

    if (this.effect_lua.properties.has("lineType")) {
      this.lineType = this.effect_lua.properties.get("lineType")
    }

    if (this.effect_lua.properties.has("dilateWidth")) {
      this.dis = Math.max(0, this.effect_lua.properties.get("dilateWidth"))
    }

    if (this.effect_lua.properties.has("featherStart")) {
      this.featherStart = Math.max(0, this.effect_lua.properties.get("featherStart"))
    }

    if (this.effect_lua.properties.has("featherEnd")) {
      this.featherEnd = Math.max(0, this.effect_lua.properties.get("featherEnd"))
    }

    if (this.effect_lua.properties.has("outputType")) {
      this.outputType = this.effect_lua.properties.get("outputType")
    }

    if (this.outputType === 'Edge') {
      if (this.lineType === 'Line') {
        this.customMesh = this.createCustomMeshLine()
      }
      else {
        const BuiltinObject = Amaz.AmazingManager.getSingleton('BuiltinObject');
        let w = BuiltinObject.getInputTextureWidth();
        let h = BuiltinObject.getInputTextureHeight();
        if (this.effect_lua.properties.has('OutputTex')) {
          let outputTex = this.effect_lua.properties.get('OutputTex');
          w = outputTex.width;
          h = outputTex.height;
        }
        this.customMesh = this.createCustomMeshPoint(w, h)
      }
      this.MeshEntity.mesh = this.customMesh
    }
  }

  /** onLateUpdate is called once every frame after onUpdate(). */
  onLateUpdate(deltaTime) {
    // console.log(this.name, `onLateUpdate() ${deltaTime}`);
  }

  /** onEvent is called when an event arrives. */
  onEvent(event) {
    // console.log(this.name, 'onEvent()');
  }

  /** onDestroy is called when this script instance is destroyed. */
  onDestroy() {
    // console.log(this.name, 'onDestroy()');
  }
}

exports.limi_matting = limi_matting;