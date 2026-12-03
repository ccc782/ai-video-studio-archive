3import QtQuick
import GeneralBizUI
import VECreator

Loader {
    VELazyLoaderHelper { id: helper }

    property alias lazySource: helper.realSource
    property alias lazySourceComponent: helper.realSourceComponent

    source: helper.lazySource
    sourceComponent: helper.lazySourceComponent

    onStatusChanged: {
        if ((status === Loader.Ready)
                || (status === Loader.Error)) {
            helper.done();
        }
    }

    property alias priority: helper.priority
    property alias comment: helper.comment
}
