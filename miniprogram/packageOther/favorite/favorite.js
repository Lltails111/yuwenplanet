// pages/favorite/favorite.js
const app = getApp()

Page({
  data: {
    loading: true,
    currentTab: 'char',        // char/pinyin/poem
    favoriteList: [],
    
    // 各类型数量
    charCount: 0,
    pinyinCount: 0,
    poemCount: 0
  },

  onLoad(options) {
    if (options.type) {
      this.setData({ currentTab: options.type })
    }
    this.loadFavorites()
  },

  onShow() {
    this.loadFavorites()
  },

  // 加载收藏列表
  loadFavorites() {
    this.setData({ loading: true })
    
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    if (!openid) {
      this.setData({ loading: false })
      return
    }
    
    db.collection('favorites').where({
      _openid: openid,
      questionType: this.data.currentTab
    }).orderBy('createTime', 'desc').get().then(res => {
      const favoriteList = res.data.map(item => ({
        ...item,
        createTime: this.formatTime(item.createTime),
        title: this.getTitle(item)
      }))
      
      this.setData({
        favoriteList,
        loading: false
      })
      
      // 更新各类型数量
      this.updateCounts()
    }).catch(err => {
      console.error('加载收藏失败', err)
      this.setData({ loading: false })
    })
  },

  // 获取标题
  getTitle(item) {
    switch (item.questionType) {
      case 'char':
        return item.characters?.map(c => `${c.char}(${c.correctWord})`).join('、') || '形近字组词'
      case 'pinyin':
        return item.word || '拼音练习'
      case 'poem':
        return item.poemTitle || '古诗词'
      default:
        return '收藏内容'
    }
  },

  // 格式化时间
  formatTime(date) {
    if (!date) return '未知'
    try {
      const d = new Date(date)
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    } catch (e) {
      return String(date).substring(0, 10)
    }
  },

  // 更新各类型数量
  updateCounts() {
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    if (!openid) return
    
    db.collection('favorites').where({
      _openid: openid,
      questionType: 'char'
    }).count().then(res => {
      this.setData({ charCount: res.total })
    })
    
    db.collection('favorites').where({
      _openid: openid,
      questionType: 'pinyin'
    }).count().then(res => {
      this.setData({ pinyinCount: res.total })
    })
    
    db.collection('favorites').where({
      _openid: openid,
      questionType: 'poem'
    }).count().then(res => {
      this.setData({ poemCount: res.total })
    })
  },

  // 切换标签页
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.currentTab) return
    
    this.setData({
      currentTab: tab,
      loading: true,
      favoriteList: []
    })
    
    this.loadFavorites()
  },

  // 查看详情（跳转到对应任务页面）
  goToReview(e) {
    const item = e.currentTarget.dataset.item
    
    let url = ''
    switch (item.questionType) {
      case 'char':
        url = `/packageTask/task-char/task-char?grade=${item.grade || 1}`
        break
      case 'pinyin':
        url = `/packageTask/task-pinyin/task-pinyin?grade=${item.grade || 1}`
        break
      case 'poem':
        url = `/packageTask/task-poem/task-poem?grade=${item.grade || 1}`
        break
      default:
        return
    }
    
    wx.navigateTo({ url })
  },

  // 跳转到挑战页面（从空状态）
  goToTask() {
    let url = ''
    switch (this.data.currentTab) {
      case 'char':
        url = '/packageTask/task-char/task-char?grade=1'
        break
      case 'pinyin':
        url = '/packageTask/task-pinyin/task-pinyin?grade=1'
        break
      case 'poem':
        url = '/packageTask/task-poem/task-poem?grade=1'
        break
      default:
        url = '/packageTask/task-char/task-char?grade=1'
    }
    
    wx.navigateTo({ url })
  },

  // 取消收藏（单条移除）
  removeFavorite(e) {
    const id = e.currentTarget.dataset.id
    
    wx.showModal({
      title: '确认取消收藏',
      content: '确定要移除这条收藏吗？',
      success: (res) => {
        if (res.confirm) {
          const db = wx.cloud.database()
          db.collection('favorites').doc(id).remove().then(() => {
            wx.showToast({
              title: '已取消收藏',
              icon: 'success'
            })
            this.loadFavorites()
          }).catch(err => {
            console.error('取消收藏失败', err)
            wx.showToast({
              title: '操作失败',
              icon: 'none'
            })
          })
        }
      }
    })
  },

  // 清空全部收藏
  deleteAllFavorite() {
    if (this.data.favoriteList.length === 0) return
    
    wx.showModal({
      title: '确认清空',
      content: `确定要清空「${this.getTabName()}」分类下的所有收藏吗？`,
      confirmColor: '#f56c6c',
      success: (res) => {
        if (res.confirm) {
          const db = wx.cloud.database()
          const openid = app.globalData.openid
          
          db.collection('favorites').where({
            _openid: openid,
            questionType: this.data.currentTab
          }).get().then(res => {
            const promises = res.data.map(item => 
              db.collection('favorites').doc(item._id).remove()
            )
            return Promise.all(promises)
          }).then(() => {
            wx.showToast({
              title: '清空成功',
              icon: 'success'
            })
            this.loadFavorites()
          }).catch(err => {
            console.error('清空失败', err)
            wx.showToast({
              title: '清空失败',
              icon: 'none'
            })
          })
        }
      }
    })
  },

  // 获取当前标签页名称
  getTabName() {
    const names = {
      char: '形近字',
      pinyin: '拼音',
      poem: '古诗词'
    }
    return names[this.data.currentTab] || '收藏'
  },

  // 分享
  onShareAppMessage() {
    return {
      title: '我的收藏 - 每日语文星球',
      path: '/pages/favorite/favorite'
    }
  }
})