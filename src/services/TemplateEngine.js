

const TEMPLATES = {
  'binary search': `def binary_search(arr, target):
    low = 0
    high = len(arr) - 1

    while low <= high:
        mid = (low + high) // 2

        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1

    return -1`,

  'linear search': `def linear_search(arr, target):
    for i in range(len(arr)):
        if arr[i] == target:
            return i
    return -1`,

  'bubble sort': `def bubble_sort(arr):
    n = len(arr)

    for i in range(n):
        for j in range(0, n - i - 1):
            if arr[j] > arr[j + 1]:
                temp = arr[j]
                arr[j] = arr[j + 1]
                arr[j + 1] = temp

    return arr`,

  'merge sort': `def merge_sort(arr):
    if len(arr) <= 1:
        return arr

    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])

    return merge(left, right)

def merge(left, right):
    result = []
    i = 0
    j = 0

    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            result.append(left[i])
            i = i + 1
        else:
            result.append(right[j])
            j = j + 1

    result.extend(left[i:])
    result.extend(right[j:])
    return result`,

  'insertion sort': `def insertion_sort(arr):
    for i in range(1, len(arr)):
        key = arr[i]
        j = i - 1

        while j >= 0 and arr[j] > key:
            arr[j + 1] = arr[j]
            j = j - 1

        arr[j + 1] = key

    return arr`,

  'selection sort': `def selection_sort(arr):
    n = len(arr)

    for i in range(n):
        min_idx = i
        for j in range(i + 1, n):
            if arr[j] < arr[min_idx]:
                min_idx = j

        temp = arr[i]
        arr[i] = arr[min_idx]
        arr[min_idx] = temp

    return arr`,

  'factorial': `def factorial(n):
    if n == 0:
        return 1
    return n * factorial(n - 1)`,

  'fibonacci': `def fibonacci(n):
    if n <= 0:
        return 0
    elif n == 1:
        return 1

    a = 0
    b = 1

    for i in range(2, n + 1):
        t1 = a + b
        a = b
        b = t1

    return b`,

  'prime': `def is_prime(n):
    if n < 2:
        return False
    if n == 2:
        return True
    if n % 2 == 0:
        return False

    i = 3
    while i * i <= n:
        if n % i == 0:
            return False
        i = i + 2

    return True`,

  'palindrome': `def is_palindrome(s):
    s = s.lower()
    left = 0
    right = len(s) - 1

    while left < right:
        if s[left] != s[right]:
            return False
        left = left + 1
        right = right - 1

    return True`,

  'reverse string': `def reverse_string(s):
    result = ""
    i = len(s) - 1

    while i >= 0:
        result = result + s[i]
        i = i - 1

    return result`,

  'linked list': `class Node:
    def __init__(self, data):
        self.data = data
        self.next = None

class LinkedList:
    def __init__(self):
        self.head = None

    def append(self, data):
        new_node = Node(data)
        if self.head is None:
            self.head = new_node
            return
        current = self.head
        while current.next is not None:
            current = current.next
        current.next = new_node

    def print_list(self):
        current = self.head
        while current is not None:
            print(current.data)
            current = current.next`,

  'stack': `class Stack:
    def __init__(self):
        self.items = []

    def push(self, item):
        self.items.append(item)

    def pop(self):
        if not self.is_empty():
            return self.items.pop()
        return None

    def peek(self):
        if not self.is_empty():
            return self.items[-1]
        return None

    def is_empty(self):
        return len(self.items) == 0

    def size(self):
        return len(self.items)`,

  'queue': `class Queue:
    def __init__(self):
        self.items = []

    def enqueue(self, item):
        self.items.append(item)

    def dequeue(self):
        if not self.is_empty():
            return self.items.pop(0)
        return None

    def front(self):
        if not self.is_empty():
            return self.items[0]
        return None

    def is_empty(self):
        return len(self.items) == 0

    def size(self):
        return len(self.items)`,
};

// Alias map: additional spoken phrases → template key
const ALIASES = {
  'binary search':   'binary search',
  'binarysearch':    'binary search',
  'binary':          'binary search',
  'linear search':   'linear search',
  'linearsearch':    'linear search',
  'linear':          'linear search',
  'bubble sort':     'bubble sort',
  'bubblesort':      'bubble sort',
  'merge sort':      'merge sort',
  'mergesort':       'merge sort',
  'insertion sort':  'insertion sort',
  'insertionsort':   'insertion sort',
  'selection sort':  'selection sort',
  'selectionsort':   'selection sort',
  'factorial':       'factorial',
  'fibonacci':       'fibonacci',
  'fib':             'fibonacci',
  'prime number':    'prime',
  'prime':           'prime',
  'check prime':     'prime',
  'is prime':        'prime',
  'palindrome':      'palindrome',
  'check palindrome':'palindrome',
  'reverse string':  'reverse string',
  'reverse':         'reverse string',
  'linked list':     'linked list',
  'linkedlist':      'linked list',
  'stack':           'stack',
  'queue':           'queue',
};

/**
 * Detect if the transcript matches a known template.
 * Returns the template key string, or null if no match.
 */
export function detectTemplate(text) {
  if (!text) return null;
  const lower = text.toLowerCase().trim();

  // Try aliases from longest to shortest to prefer specific matches
  const sortedAliases = Object.keys(ALIASES).sort((a, b) => b.length - a.length);

  for (const alias of sortedAliases) {
    if (lower.includes(alias)) {
      return ALIASES[alias];
    }
  }

  return null;
}

/**
 * Return the pre-written code for a detected template key.
 */
export function getTemplateCode(key) {
  return TEMPLATES[key] || null;
}
